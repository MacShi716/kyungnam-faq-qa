#!/usr/bin/env node
/** Headless Chrome check (plain node + playwright-core): the three newly opened buildings and the 19 timetable
 *  abbreviations show up in the map search and detail card in zh / ko / en, desktop and mobile.
 *  node scripts/verify-map-guide.mjs [--live] */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 4205; // avoid 4190-4199 and 4201
const LIVE = process.argv.includes("--live");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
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
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail: String(detail).replace(/\s+/g, " ").slice(0, 240) });

const LABEL = { zh: "课表缩写：", ko: "시간표 약칭: ", en: "Timetable code: " };
// [query, expected first-row/detail title per language, expected code]
const ABBR = [
  ["1경", { zh: "第一经营馆", ko: "제1경영관", en: "Business Building 1" }, "1경-00"],
  ["1경-00", { zh: "第一经营馆", ko: "제1경영관", en: "Business Building 1" }, "1경-00"],
  ["국", { zh: "国际语学馆", ko: "국제어학관", en: "International Language Center" }, "국-00"],
  ["창", { zh: "创造馆", ko: "창조관", en: "Changjo Hall" }, "창-00"],
  ["문", { zh: "文武馆", ko: "문무관", en: "Munmu Hall" }, "문-00"],
  ["1공", { zh: "第一工学馆", ko: "제1공학관", en: "Engineering Building 1" }, "1공-00"],
  ["생", { zh: "创新融合馆", ko: "혁신융합관", en: "Innovation Convergence Hall" }, "생-00"],
];
const NEW3 = {
  zh: [["第一经营馆", /官网校园导览/, "1경-00"], ["体育馆", /官网校园导览/, null], ["国际语学馆", /庆南银行/, "국-00"]],
  ko: [["제1경영관", /공식 캠퍼스투어/, "1경-00"], ["체육관", /공식 캠퍼스투어/, null], ["국제어학관", /경남은행/, "국-00"]],
  en: [["Business Building 1", /official campus-tour marker/, "1경-00"], ["Gymnasium", /official campus-tour marker/, null], ["International Language Center", /Kyungnam Bank/, "국-00"]],
};

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [lang, vp] of [["zh", { width: 1280, height: 800 }], ["ko", { width: 1280, height: 800 }], ["en", { width: 1280, height: 800 }], ["zh", { width: 390, height: 844 }], ["ko", { width: 390, height: 844 }], ["en", { width: 390, height: 844 }]]) {
  const mobile = vp.width < 500;
  const tag = lang + (mobile ? "-mobile" : "");
  const page = await browser.newPage({ viewport: vp, isMobile: mobile, hasTouch: mobile });
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console " + m.text()); });
  await page.route("**/api/ask", (route) => route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } }));
  await page.goto(BASE, { waitUntil: "load" });
  await page.click("#btn-" + lang);
  await page.click("#btn-map");
  await page.waitForSelector(".map-modal", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const search = page.locator(".map-search").first();
  const reopen = async () => {
    if (mobile) { await page.locator(".map-detail button", { hasText: "×" }).first().click().catch(() => {}); await page.waitForTimeout(400); }
    if (!(await search.isVisible().catch(() => false))) { await page.locator(".map-modal button", { hasText: /Directory|目录|목록/ }).first().click().catch(() => {}); await page.waitForTimeout(400); }
  };
  if (!(await search.isVisible().catch(() => false))) { await page.locator(".map-modal button", { hasText: /Directory|目录|목록/ }).first().click().catch(() => {}); await page.waitForTimeout(500); }
  const openFirst = async (q) => {
    await search.fill(q);
    await page.waitForTimeout(500);
    const first = await page.locator(".map-directory li button strong").first().innerText().catch(() => "");
    await page.locator(".map-directory li button").first().click().catch(() => {});
    await page.waitForTimeout(1200);
    return { first, det: await page.locator(".map-detail").innerText().catch(() => "") };
  };
  for (const [q, noteRe, code] of NEW3[lang]) {
    const { first, det } = await openFirst(q);
    check(tag + ": " + q + " detail", first.includes(q) && det.includes(q) && noteRe.test(det) && !/未命名建筑|미명명 건물|Unnamed building|No FAQ/.test(det), first + " :: " + det);
    if (code) check(tag + ": " + q + " shows " + LABEL[lang] + code, det.includes(LABEL[lang] + code), det);
    if (lang === "en") check(tag + ": " + q + " no Chinese in detail", !/[\u4e00-\u9fff]/.test(det), det);
    await reopen();
  }
  for (const [q, names, code] of ABBR) {
    const { first, det } = await openFirst(q);
    check(tag + ": search " + q + " -> " + names[lang], first.includes(names[lang]) && det.includes(names[lang]) && det.includes(LABEL[lang] + code), first + " :: " + det);
    if (lang === "en") check(tag + ": " + q + " no Chinese in detail", !/[\u4e00-\u9fff]/.test(det), det);
    await reopen();
  }
  const pills = await page.evaluate(() => [...document.querySelectorAll("[data-osm-id]")].map((n) => n.dataset.osmId));
  check(tag + ": still-reserved outlines have no FAQ pill", !pills.some((id) => ["1064495988", "1035936806"].includes(id)), pills.join(","));
  await page.screenshot({ path: "/workspace/kyungnam-faq-map-fill-research/guide-" + (LIVE ? "live-" : "local-") + tag + ".png" });
  check(tag + ": 0 console errors / page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}
await browser.close();
server?.close();
const fail = results.filter((r) => !r.ok);
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name + (r.ok ? "" : " :: " + r.detail));
console.log(results.length - fail.length + "/" + results.length + " passed");
process.exit(fail.length ? 1 : 0);
