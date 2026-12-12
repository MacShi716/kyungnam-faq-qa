#!/usr/bin/env node
/** Headless Chrome checks for the 2026-12-12 QA fixes (no Playwright test runner; it hangs on the box).
 *  node scripts/verify-qa-1212.mjs          local copy, relay mocked
 *  node scripts/verify-qa-1212.mjs --live   live GitHub Pages site and the real relay */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 4203; // avoid 4190-4199 and 4201
const LIVE = process.argv.includes("--live");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".ico": "image/x-icon", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".bin": "application/octet-stream" };
const server = LIVE ? null : await new Promise((resolve) => {
  const s = createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    try { res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }); res.end(readFileSync(join(ROOT, decodeURIComponent(file)))); }
    catch { res.writeHead(404); res.end("missing"); }
  });
  s.listen(PORT, "127.0.0.1", () => resolve(s));
});
const BASE = LIVE ? "https://macshi716.github.io/kyungnam-faq-qa/" : "http://127.0.0.1:" + PORT + "/";
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail: String(detail).slice(0, 220) }); };

function lum(rgb) {
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const parse = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const posts = [];
if (!LIVE) {
  await page.route("**/api/ask", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
    let p = {}; try { p = JSON.parse(route.request().postData() || "{}"); } catch {}
    posts.push(p);
    const ans = /ramen/i.test(p.question) ? "About ramen near the school: the official FAQ does not mention restaurants."
      : p.lang === "ko" ? "모의 답변입니다." : p.lang === "en" ? "Mock answer." : "这是模拟回答。官方 FAQ 没有提到这一点，建议向院系办公室确认。官方 FAQ 中未找到相关条目，建议联系系办公室确认。";
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ answer: ans }) });
  });
} else {
  page.on("request", (r) => { if (r.url().includes("/api/ask") && r.method() === "POST") { try { posts.push(JSON.parse(r.postData() || "{}")); } catch {} } });
}
const ask = async (text) => { await page.fill("#input", text); await page.click("#btn-send"); };
const lastBot = () => page.locator("#thread .card:not(.user)").last().innerText();
const waitBot = async (re, ms = 20000) => { await page.waitForFunction((src) => { const els = document.querySelectorAll("#thread .card:not(.user)"); const el = els[els.length - 1]; return el && new RegExp(src).test(el.innerText); }, re.source, { timeout: ms }).catch(() => {}); return lastBot(); };

await page.goto(BASE + (LIVE ? "?v=" + Date.now() : ""), { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => { try { localStorage.removeItem("faq_ui_lang"); } catch {} });
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(800);

// N8 + N6: title and placeholder per language (switch quickly during a fade to catch the race)
for (const [lang, re, titleRe] of [["ko", /[가-힣]/, /경남대/], ["en", /^[\x00-\x7f]+$/, /Kyungnam/], ["zh", /[\u4e00-\u9fff]/, /庆南大学/]]) {
  await page.click("#btn-" + lang);
  await page.waitForTimeout(3300);
  const ph = await page.locator("#ph").innerText();
  const title = await page.title();
  check(lang + ": placeholder language", re.test(ph), ph);
  check(lang + ": document.title", titleRe.test(title), title);
}

// A: capital of Korea
await page.click("#btn-zh");
posts.length = 0;
await ask("韩国的首都是哪里？");
let t = await waitBot(/超出本站范围/, 5000);
check("A: 韩国的首都 → out of scope, no AI call", /超出本站范围/.test(t) && !/首尔|F86/.test(t) && posts.length === 0, t);

// N2: typo
await ask("图书管几点关门");
t = await waitBot(/06:00/, 5000);
check("N2: 图书管几点关门 → library FAQ incl. 2F 06:00~24:00", /06:00\s*~\s*24:00/.test(t) && /引自官方页面/.test(t), t);
check("B: zh library answer translates 휴 플레이스", /休憩区/.test(t) && !/[·、]휴 플레이스[、，]/.test(t), t);

// N3: president
await ask("庆南大学校长是谁？");
t = await waitBot(/校长/, 5000);
check("N3: 校长 → not in FAQ, no address FAQ", /没有收录校长/.test(t) && !/055-245-5000|51767|引自官方页面/.test(t), t);

// N10: identity
await ask("你是谁？");
t = await waitBot(/助手/, 5000);
check("N10: 你是谁 → no model/vendor name", /FAQ 问答助手/.test(t) && !/智谱|GLM|glm/i.test(t), t);

// C: dorm tags
await ask("宿舍怎么申请");
t = await waitBot(/生活馆/, 5000);
check("C: dorm answer has no raw bracket tags", !/\[随时招生\]|\[军事·男\]/.test(t) && /军事类男生/.test(t), t);

// N12: follow-up after tuition
await page.click("#btn-clear");
await ask("学费什么时候交");
await waitBot(/./, 5000);
posts.length = 0;
await ask("那怎么申请？");
t = await waitBot(/./, 15000);
await page.waitForTimeout(LIVE ? 9000 : 1500);
t = await lastBot();
const fu = posts.at(-1);
check("N12: 那怎么申请 after tuition is not the dorm FAQ", !/汉马生活馆可供|生活馆行政室/.test(t) && fu && (fu.history || []).some((m) => /学费/.test(m.content)), t + " | posts=" + posts.length);

// N11: duplicated fallback lines (mock only)
if (!LIVE) {
  await page.click("#btn-clear");
  await ask("wifi密码是多少");
  t = await waitBot(/模拟|官方/, 8000);
  await page.waitForTimeout(800); t = await lastBot();
  check("N11: only one 'not in FAQ' sentence", (t.match(/官方 FAQ/g) || []).length === 1, t);
}

// N5: EN ramen then Chinese question
await page.click("#btn-en");
await page.click("#btn-clear");
posts.length = 0;
await ask("Is there a good ramen restaurant near the school?");
await page.waitForTimeout(LIVE ? 9000 : 1500);
await ask("国际学生可以在校外兼职吗？");
await page.waitForTimeout(LIVE ? 10000 : 1500);
t = await lastBot();
const p2 = posts.at(-1) || {};
const orphan = (p2.history || []).some((m, i, a) => m.role === "user" && (!a[i + 1] || a[i + 1].role !== "assistant"));
check("N5: Chinese question after EN ramen answers the new question", !/拉面|ramen/i.test(t) && !orphan, t + " | hist=" + JSON.stringify(p2.history || []).slice(0, 120));

// N9: Kyungnam Bank
await ask("When do I pay tuition?");
t = await waitBot(/Bank/, 8000);
check("N9: English tuition answer says Kyungnam Bank", /Kyungnam Bank/.test(t) && !/Kyungsangnam/.test(t), t);

// N7: KO UI, Chinese question → sources/chips in Chinese
await page.click("#btn-ko");
await page.click("#btn-clear");
await ask("选课网站是什么？");
await page.waitForTimeout(LIVE ? 10000 : 1500);
t = await lastBot();
check("N7: KO UI + Chinese question → no Korean FAQ titles in the reply", !/수강신청은 언제 해요/.test(t), t);

// N14: badge contrast (light theme)
await page.click("#btn-zh");
await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
await page.click("#btn-clear");
await ask("宿舍怎么申请");
await page.waitForTimeout(600);
const col = await page.evaluate(() => { const b = document.querySelector(".badge.ok"); if (!b) return null; const cs = getComputedStyle(b); return { fg: cs.color, bg: cs.backgroundColor, theme: document.documentElement.dataset.theme }; });
if (col) {
  const fg = parse(col.fg), bg = parse(col.bg);
  const card = parse(await page.evaluate(() => getComputedStyle(document.querySelector("#thread .card:not(.user)")).backgroundColor));
  const alpha = /rgba/.test(col.bg) ? Number((col.bg.match(/[\d.]+/g) || [])[3] || 1) : 1;
  const under = bg.map((v, i) => v * alpha + (card[i] ?? 255) * (1 - alpha));
  const L1 = lum(fg), L2 = lum(under);
  const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
  check("N14: 引自官方页面 badge contrast >= 4.5", ratio >= 4.5, ratio.toFixed(2) + " " + JSON.stringify(col));
} else check("N14: badge found", false);

// N1 / N4 / N13: map in English
await page.click("#btn-en");
await page.click("#btn-map");
await page.waitForSelector(".map-modal", { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(6000);
const mapText = await page.locator(".map-modal").innerText().catch(() => "");
const toolbarText = await page.locator(".map-toolbar").innerText().catch(() => "");
check("N1: EN map toolbar is English", /Close/.test(toolbarText) && !/[\u4e00-\u9fff]/.test(toolbarText), toolbarText.replace(/\s+/g, " "));
const search = page.locator(".map-search").first();
if (await search.count()) {
  if (!(await search.isVisible())) { await page.locator(".map-modal button", { hasText: /Directory/ }).first().click().catch(() => {}); await page.waitForTimeout(500); }
  await search.fill("library");
  await page.waitForTimeout(600);
  const list = await page.locator(".map-directory").innerText().catch(() => "");
  check("N13: map search 'library' finds Central Library", /Central Library/.test(list), list.replace(/\s+/g, " "));
  await search.fill("图书馆");
  await page.waitForTimeout(600);
  const list2 = await page.locator(".map-directory").innerText().catch(() => "");
  check("N13: map search 图书馆 has no Engineering Building 1", /Central Library/.test(list2) && !/Engineering Building 1\b/.test(list2), list2.replace(/\s+/g, " "));
  await page.locator(".map-directory li button").first().click().catch(() => {});
  await page.waitForTimeout(1500);
  const det = await page.locator(".map-detail").innerText().catch(() => "");
  check("N4: library hours in map detail are KST 09:00–18:00 / 06:00–24:00", /09:00–18:00/.test(det) && /06:00–24:00/.test(det) && !/Shanghai|上海|상하이/.test(det), det.replace(/\s+/g, " "));
  check("N1: EN map detail chrome is English", /Hours/.test(det), det.replace(/\s+/g, " ").slice(0, 160));
} else check("N13: map search box present", false, mapText.slice(0, 200));
await page.screenshot({ path: "/workspace/qa/kyungnam-faq/2026-12-12/fix-" + (LIVE ? "live" : "local") + "-map-en.png" });

await browser.close();
if (server) server.close();
let fail = 0;
for (const r of results) { if (!r.ok) fail++; console.log((r.ok ? "PASS " : "FAIL ") + r.name + (r.ok ? "" : "  :: " + r.detail.replace(/\s+/g, " "))); }
console.log(fail ? fail + " FAILED" : "ALL PASS (" + results.length + ")");
process.exit(fail ? 1 : 0);
