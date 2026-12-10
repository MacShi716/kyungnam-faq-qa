#!/usr/bin/env node
/**
 * Headless Chrome checks for language-switch history, pool non-hit, and Korean dedupe.
 * Avoids the hanging Playwright test runner on this box.
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 4202; // avoid 4190-4199 and 4201
const LIVE = process.argv.includes("--live") ? "https://macshi716.github.io/kyungnam-faq-qa/" : null;

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".ico": "image/x-icon", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };

function startServer() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
      let file = url.pathname === "/" ? "/index.html" : url.pathname;
      try {
        const body = readFileSync(join(ROOT, decodeURIComponent(file)));
        res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
        res.end(body);
      } catch {
        res.writeHead(404); res.end("missing");
      }
    });
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

async function ask(page, text) {
  await page.fill("#input", text);
  await page.click("#btn-send");
}

async function lastBotText(page) {
  return page.locator("#thread .card:not(.user)").last().innerText();
}

async function run(baseURL, label) {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  const posts = [];
  await page.route("**/api/ask", async (route) => {
    const body = route.request().postData() || "{}";
    let parsed = {};
    try { parsed = JSON.parse(body); } catch {}
    posts.push(parsed);
    const lang = parsed.lang === "ko" ? "ko" : parsed.lang === "en" ? "en" : "zh";
    const answer = lang === "ko"
      ? "모의 답변입니다. 학과 사무실에서 확인하세요."
      : lang === "en"
        ? "Mock answer."
        : "这是模拟回答。";
    // Simulate a duplicated Korean office line when asked in Korean with context missing
    const payload = lang === "ko" && /수영장|수영/.test(String(parsed.question || ""))
      ? { answer: "공식 FAQ에는 수영장에 대한 내용이 없습니다. 학과 사무실이나 국제처에 확인하세요. 학과 사무실이나 국제처에 확인하세요." }
      : { answer };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
  await page.goto(baseURL, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.evaluate(() => { try { localStorage.removeItem("faq_ui_lang"); } catch {} });
  await page.reload({ waitUntil: "domcontentloaded" });

  const results = [];

  // 1) Chinese ask → switch UI to Korean → Korean ask must not carry Chinese assistant history
  await ask(page, "你几岁了");
  await page.waitForFunction(() => {
    const el = document.querySelector("#thread .card:not(.user)");
    return el && /模拟|AI|助手|岁/.test(el.innerText);
  }, null, { timeout: 15000 }).catch(() => {});
  const zhPost = posts.at(-1);
  results.push({ name: `${label}: first zh lang`, ok: zhPost && zhPost.lang === "zh", detail: zhPost && zhPost.lang });

  await page.click("#btn-ko");
  await ask(page, "나는 누구인가요?");
  await page.waitForTimeout(800);
  const koPost = posts.at(-1);
  const hist = JSON.stringify(koPost && koPost.history || []);
  const noZhLeak = !hist.includes("这是模拟回答") && !(koPost.history || []).some((m) => m.role === "assistant" && /[\u4e00-\u9fff]/.test(m.content || ""));
  results.push({ name: `${label}: ko follow-up lang`, ok: koPost && koPost.lang === "ko", detail: koPost && koPost.lang });
  results.push({ name: `${label}: no Chinese assistant history after UI switch`, ok: noZhLeak, detail: hist.slice(0, 200) });

  // 2) Pool question must not become an instant F41 FAQ card
  await page.click("#btn-zh");
  await page.click("#btn-clear");
  posts.length = 0;
  await ask(page, "庆南大学有游泳池吗");
  await page.waitForTimeout(1200);
  const bot = await lastBotText(page);
  const hitF41 = /51767|055-245-5000|总机|대표전화|경남대학로/.test(bot);
  const wentAiOrScope = posts.length > 0 || /官方 FAQ|超出|没有提到|AI|确认/.test(bot);
  results.push({ name: `${label}: pool does not hit F41 address`, ok: !hitF41, detail: bot.slice(0, 160).replace(/\s+/g, " ") });
  results.push({ name: `${label}: pool goes to AI/no-entry path`, ok: wentAiOrScope && !hitF41, detail: `posts=${posts.length}` });

  // 3) If AI returns duplicated Korean office line, UI should show it once (local page only; live uses real relay)
  if (!LIVE) {
    await page.click("#btn-ko");
    await page.click("#btn-clear");
    posts.length = 0;
    await ask(page, "학교 수영장 있어요?");
    await page.waitForTimeout(1500);
    const koBot = await lastBotText(page);
    const n = (koBot.match(/학과 사무실이나 국제처에 확인하세요/g) || []).length;
    results.push({ name: `${label}: Korean office line deduped in UI`, ok: n <= 1, detail: `count=${n}; ${koBot.slice(0, 180).replace(/\s+/g, " ")}` });
  }

  await browser.close();
  return results;
}

const server = LIVE ? null : await startServer();
try {
  const base = LIVE || `http://127.0.0.1:${PORT}/`;
  const results = await run(base, LIVE ? "live" : "local");
  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name} :: ${r.detail}`);
    if (!r.ok) failed += 1;
  }
  if (failed) process.exitCode = 1;
} finally {
  if (server) server.close();
}
