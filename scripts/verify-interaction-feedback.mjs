#!/usr/bin/env node
/** Headless Chrome checks for the interaction-feedback pass (plain node, no Playwright test runner).
 *  node scripts/verify-interaction-feedback.mjs          local copy, relay mocked
 *  node scripts/verify-interaction-feedback.mjs --live   live GitHub Pages + real relay */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 4207; // avoid 4190-4199 and 4201
const LIVE = process.argv.includes("--live");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".ico": "image/x-icon", ".mjs": "text/javascript", ".png": "image/png", ".bin": "application/octet-stream" };
const server = LIVE ? null : await new Promise((resolve) => {
  const s = createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const file = url.pathname === "/" ? "/index.html" : url.pathname;
    try { res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }); res.end(readFileSync(join(ROOT, decodeURIComponent(file)))); }
    catch { res.writeHead(404); res.end("missing"); }
  });
  s.listen(PORT, "127.0.0.1", () => resolve(s));
});
const BASE = LIVE ? "https://macshi716.github.io/kyungnam-faq-qa/?v=" + Date.now() : "http://127.0.0.1:" + PORT + "/";
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok }); console.log((ok ? "PASS " : "FAIL ") + name + (ok && !process.env.VERBOSE ? "" : "  :: " + String(detail).replace(/\s+/g, " ").slice(0, 300))); };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const TOAST = {
  zh: { copied: "已复制回答", lang: "已切换为中文", dark: "已切换深色模式", light: "已切换浅色模式", locate: /^已定位到 \S+/ },
  ko: { copied: "답변을 복사했습니다", lang: "한국어로 전환했습니다", dark: "다크 모드로 전환했습니다", light: "라이트 모드로 전환했습니다", locate: /^.+ 위치로 이동했습니다$/ },
  en: { copied: "Answer copied", lang: "Switched to English", dark: "Switched to dark mode", light: "Switched to light mode", locate: /^Located .+/ },
};
const BUSY = { zh: "回复中…", ko: "답변 중…", en: "Replying…" };

async function run(label, ctxOpts, reduced) {
  const tag = "[" + label + "] ";
  const ctx = await browser.newContext({ ...ctxOpts, reducedMotion: reduced ? "reduce" : "no-preference", permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  let consoleErrors = 0, pageErrors = 0;
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error") { consoleErrors++; errs.push(m.text().slice(0, 160)); } });
  page.on("pageerror", (e) => { pageErrors++; errs.push("PAGEERR " + e.message.slice(0, 160)); });
  await page.addInitScript(() => {
    window.__scrollLog = [];
    const ws = window.scrollTo.bind(window);
    window.scrollTo = function (a, b) { window.__scrollLog.push(a && typeof a === "object" ? (a.behavior || "auto") : "auto"); return ws(a, b); };
    const si = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (o) { window.__scrollLog.push(o && typeof o === "object" ? (o.behavior || "auto") : "auto"); return si.call(this, o); };
    window.__toastTexts = [];
    window.__sawStreamBreath = false;
    window.__sawLoadingBreath = false;
    document.addEventListener("DOMContentLoaded", () => {
      const t = document.getElementById("toast");
      if (t) new MutationObserver(() => { if (t.textContent) window.__toastTexts.push(t.textContent); }).observe(t, { childList: true, characterData: true, subtree: true });
      new MutationObserver(() => {
        if (document.querySelector(".ai-stream ~ .ai-breath")) window.__sawStreamBreath = true;
        if (document.querySelector(".ai-loading ~ .ai-breath")) window.__sawLoadingBreath = true;
      }).observe(document.getElementById("thread"), { childList: true, subtree: true });
    });
  });
  if (!LIVE) {
    await page.route("**/api/ask", async (route) => {
      const req = route.request();
      if (req.method() !== "POST") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
      let p = {}; try { p = JSON.parse(req.postData() || "{}"); } catch {}
      await new Promise((r) => setTimeout(r, 1800));
      const text = p.lang === "ko" ? "모의 답변입니다." : p.lang === "en" ? "Mock answer." : "这是模拟回答。";
      if (p.stream) return route.fulfill({ status: 200, contentType: "application/x-ndjson", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ d: text.slice(0, 3) }) + "\n" + JSON.stringify({ d: text.slice(3) }) + "\n" + JSON.stringify({ done: true }) + "\n" });
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ answer: text }) });
    });
  }
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1500);
  const toastState = () => page.evaluate(() => { const t = document.getElementById("toast"); const r = t.getBoundingClientRect(); return { shown: t.classList.contains("show"), text: t.textContent, count: document.querySelectorAll(".toast").length, live: t.getAttribute("aria-live"), rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, vw: innerWidth, vh: innerHeight, dur: getComputedStyle(t).transitionDuration }; });
  const overlapsInput = () => page.evaluate(() => { const t = document.getElementById("toast").getBoundingClientRect(); const i = document.getElementById("prompt-bar").getBoundingClientRect(); return !(t.bottom <= i.top || t.top >= i.bottom || t.right <= i.left || t.left >= i.right); });
  const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = async () => { const c = await page.evaluate(() => { const cs = getComputedStyle(document.getElementById("toast")); const f = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number); return { fg: f(cs.color), bg: f(cs.backgroundColor) }; }); const a = lum(c.fg), b = lum(c.bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  const pause = (ms) => page.waitForTimeout(ms);

  // initial load: no toast
  const t0 = await toastState();
  check(tag + "initial load: no toast shown or text, aria-live=polite", !t0.shown && t0.text === "" && t0.live === "polite" && !(await page.evaluate(() => window.__toastTexts.length)), JSON.stringify(t0));

  // language toasts (zh -> ko -> en -> zh), and rapid switching replaces rather than stacks
  for (const l of ["ko", "en", "zh"]) {
    await page.click("#btn-" + l); await pause(300);
    const s = await toastState();
    check(tag + "lang toast [" + l + "]", s.shown && s.text === TOAST[l].lang && s.count === 1 && !(await overlapsInput()), JSON.stringify(s));
  }
  await page.click("#btn-ko"); await page.click("#btn-en"); await page.click("#btn-zh"); await pause(250);
  const rapid = await toastState();
  check(tag + "rapid lang clicks: one toast, latest text", rapid.shown && rapid.text === TOAST.zh.lang && rapid.count === 1, JSON.stringify(rapid));
  await page.click("#btn-zh"); await pause(200);
  const same = await page.evaluate(() => window.__toastTexts.length);
  await pause(2800);
  const gone = await toastState();
  check(tag + "toast auto-hides after ~2s and clears text", !gone.shown && gone.text === "", JSON.stringify(gone));

  // theme toasts in each language
  for (const l of ["zh", "ko", "en"]) {
    await page.click("#btn-" + l); await pause(200);
    const before = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    await page.click("#theme-switch"); await pause(300);
    const after = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    const s = await toastState();
    const cr = await contrast();
    check(tag + "theme toast [" + l + "] " + before + "->" + after + " contrast " + cr.toFixed(1), after !== before && s.shown && s.text === TOAST[l][after] && cr >= 4.5 && s.count === 1 && !(await overlapsInput()), JSON.stringify(s));
    await page.click("#theme-switch"); await pause(300);
    const cr2 = await contrast();
    check(tag + "theme toast back [" + l + "] contrast " + cr2.toFixed(1), (await toastState()).text === TOAST[l][before] && cr2 >= 4.5, "");
  }
  await page.click("#btn-zh"); await pause(2600);

  // chips: press feedback
  const chip = page.locator("#thread .examples button, #thread .chips button").first();
  if (await chip.count()) {
    const box = await chip.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await pause(350);
    const hoverCanHover = await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches);
    const hov = await chip.evaluate((el) => getComputedStyle(el).transform);
    await page.mouse.down(); await pause(350);
    const act = await chip.evaluate((el) => ({ tf: getComputedStyle(el).transform, dur: getComputedStyle(el).transitionDuration }));
    await page.mouse.move(2, 2); await page.mouse.up(); await pause(300);
    if (reduced) check(tag + "reduced: chip hover/active has no transform and no transition", (hov === "none" || /matrix\(1, 0, 0, 1, 0, 0\)/.test(hov)) && (act.tf === "none" || /matrix\(1, 0, 0, 1, 0, 0\)/.test(act.tf)) && /^0s(, 0s)*$/.test(act.dur), hov + " | " + JSON.stringify(act));
    else check(tag + "chip press: active scales down" + (hoverCanHover ? ", hover lifts" : ""), /matrix\(0\.97/.test(act.tf) && (!hoverCanHover || /matrix\(1, 0, 0, 1, 0, -1\)/.test(hov)), hov + " | " + JSON.stringify(act));
  } else check(tag + "chips present", false, "no chips");

  // send flow: breathing state + smooth scroll
  await page.evaluate(() => { window.__scrollLog.length = 0; });
  await page.fill("#input", LIVE ? "留学生在韩国生活要注意哪些事情？请详细说明（" + (Date.now() % 10000) + "）" : "呼吸测试需要AI回答");
  await page.click("#btn-send");
  await pause(700);
  const mid = await page.evaluate(() => { const b = document.getElementById("btn-send"); const br = document.querySelector("#thread .ai-breath"); return { busy: b.classList.contains("busy"), label: b.textContent, btnAnim: getComputedStyle(b).animationName, breath: !!br, breathAnim: br ? getComputedStyle(br).animationName : "", n: document.querySelectorAll(".ai-breath").length }; });
  if (reduced) check(tag + "reduced: busy state shows but no breathing animation", mid.busy && mid.label === BUSY.zh && mid.btnAnim === "none" && (!mid.breath || mid.breathAnim === "none"), JSON.stringify(mid));
  else check(tag + "send: busy button + card breathe while replying", mid.busy && mid.label === BUSY.zh && mid.btnAnim === "sendBreathe" && mid.breath && mid.breathAnim === "aiBreathe" && mid.n === 1, JSON.stringify(mid));
  const sc1 = await page.evaluate(() => window.__scrollLog.slice());
  await page.waitForFunction(() => { const els = document.querySelectorAll("#thread .card:not(.user)"); const el = els[els.length - 1]; return el && !el.querySelector(".ai-stream") && !el.querySelector(".ai-loading") && el.querySelector(".badge"); }, null, { timeout: LIVE ? 40000 : 15000 }).catch(() => {});
  await pause(1200);
  const end = await page.evaluate(() => { const b = document.getElementById("btn-send"); return { busy: b.classList.contains("busy"), label: b.textContent, btnAnim: getComputedStyle(b).animationName, n: document.querySelectorAll(".ai-breath").length, sawLoading: window.__sawLoadingBreath, sawStream: window.__sawStreamBreath, log: window.__scrollLog.slice() }; });
  check(tag + "done: breathing ends (0 .ai-breath, button idle)", !end.busy && end.label === "发送" && end.n === 0 && end.btnAnim === "none", JSON.stringify(end));
  if (!reduced) check(tag + "streamed answer card also breathed (observer)" + (LIVE ? " [live stream may be too fast]" : ""), end.sawLoading && (end.sawStream || LIVE), JSON.stringify({ l: end.sawLoading, s: end.sawStream }));
  const behaviors = new Set(end.log);
  if (reduced) check(tag + "reduced: scroll calls never smooth", end.log.length > 0 && !behaviors.has("smooth"), JSON.stringify(end.log));
  else check(tag + "send scrolls smoothly", sc1.includes("smooth"), JSON.stringify(sc1) + " all=" + JSON.stringify(end.log));

  // FAQ answer (instant): chip click scrolls smooth; copy toast in 3 languages
  for (const [l, q] of [["zh", "图书馆几点关门？"], ["ko", "도서관 몇 시에 닫아요?"], ["en", "What time does the library close?"]]) {
    await page.click("#btn-" + l); await pause(300);
    await page.waitForFunction(() => !document.getElementById("btn-send").classList.contains("busy"), null, { timeout: 40000 });
    await page.evaluate(() => { window.__scrollLog.length = 0; });
    await page.fill("#input", q); await page.click("#btn-send");
    await page.waitForFunction(() => { const els = document.querySelectorAll("#thread .card:not(.user)"); const el = els[els.length - 1]; return el && !el.querySelector(".ai-loading") && el.querySelector(".copy-btn"); }, null, { timeout: LIVE ? 40000 : 15000 }).catch(() => {});
    await pause(500);
    const log = await page.evaluate(() => window.__scrollLog.slice());
    await page.locator("#thread .copy-btn").last().click(); await pause(300);
    const s = await toastState();
    check(tag + "copy toast [" + l + "]", s.shown && s.text === TOAST[l].copied && s.count === 1 && !(await overlapsInput()), JSON.stringify(s));
    if (!reduced) check(tag + "FAQ answer [" + l + "] scrolled smoothly", log.includes("smooth"), JSON.stringify(log));
    else check(tag + "reduced: FAQ answer [" + l + "] scroll auto", log.length > 0 && !log.includes("smooth"), JSON.stringify(log));
    await page.waitForFunction(() => !document.getElementById("btn-send").classList.contains("busy"), null, { timeout: 40000 });
  }
  // map toast
  for (const l of ["zh", "ko", "en"]) {
    await page.click("#btn-" + l); await pause(300);
    await page.evaluate(() => { window.__scrollLog.length = 0; });
    await page.click("#btn-map");
    await page.waitForSelector(".map-modal button[data-faq-id]", { state: "attached", timeout: 40000 }).catch(() => {});
    await pause(1500);
    const pre = await toastState();
    const pick = await page.evaluate(() => { const rows = [...document.querySelectorAll(".map-modal button[data-faq-id]")]; const row = rows.find((r) => /3D/.test(r.textContent)) || rows[2]; if (!row) return null; row.click(); return row.dataset.faqId; });
    await pause(700);
    const s = await toastState();
    const mlog = await page.evaluate(() => window.__scrollLog.slice());
    const onMap = await page.evaluate(() => document.getElementById("toast").classList.contains("on-map"));
    check(tag + "map locate toast [" + l + "] row=" + pick, pick && s.shown && TOAST[l].locate.test(s.text) && s.count === 1 && onMap && s.rect.t >= 0 && s.rect.b <= s.vh, JSON.stringify(s) + " pre=" + JSON.stringify(pre.shown));
    check(tag + "map: no toast before a pick [" + l + "]", !pre.shown && pre.text === "", JSON.stringify(pre));
    if (reduced) check(tag + "reduced: map list scroll never smooth", !mlog.includes("smooth"), JSON.stringify(mlog));
    await page.keyboard.press("Escape"); await pause(400);
    await page.evaluate(() => { document.querySelector(".map-modal .map-close, .map-modal [data-close]")?.click(); });
    await pause(400);
    if (await page.locator(".map-modal").count()) { await page.keyboard.press("Escape"); await pause(400); }
    await pause(2500);
  }
  check(tag + "0 console errors, 0 pageerrors", consoleErrors === 0 && pageErrors === 0, "console=" + consoleErrors + " pageerror=" + pageErrors + " " + errs.join(" | "));
  console.log(tag + "COUNTS console.error=" + consoleErrors + " pageerror=" + pageErrors);
  await page.screenshot({ path: "/workspace/qa/kyungnam-faq/2026-12-12-interaction/" + (LIVE ? "live-" : "local-") + label + ".png" }).catch(() => {});
  await ctx.close();
}
const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
await run("desktop", DESK, false);
await run("phone", PHONE, false);
await run("desktop-reduced", DESK, true);
await run("phone-reduced", PHONE, true);
await browser.close();
if (server) server.close();
const bad = results.filter((r) => !r.ok);
console.log("TOTAL " + results.length + " pass " + (results.length - bad.length) + " fail " + bad.length);
process.exit(bad.length ? 1 : 0);
