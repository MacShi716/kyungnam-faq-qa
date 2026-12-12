#!/usr/bin/env node
/** Headless Chrome check: buildings bound by official campus-tour markers show their details in zh/ko/en.
 *  node scripts/verify-map-tour.mjs [--live] */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 4204; // avoid 4190-4199 and 4201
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
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail: String(detail).replace(/\s+/g, " ").slice(0, 200) });

const TARGETS = {
  zh: [["创新融合馆", /官网校园导览/], ["第二经营馆", /官网校园导览/], ["汉马馆", /官网校园导览/], ["第三汉马", /官网校园导览/], ["保健医疗馆", /官网校园导览/]],
  ko: [["혁신융합관", /공식 캠퍼스투어/], ["제2경영관", /공식 캠퍼스투어/], ["한마관", /공식 캠퍼스투어/], ["제3한마생활관", /공식 캠퍼스투어/], ["보건의료관", /공식 캠퍼스투어/]],
  en: [["Innovation Convergence", /official campus-tour marker/], ["Business Building 2", /official campus-tour marker/], ["Hanma Hall", /official campus-tour marker/], ["Hanma Dormitory 3", /official campus-tour marker/], ["Health & Medical", /official campus-tour marker/]],
};

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [lang, vp] of [["zh", { width: 1280, height: 800 }], ["ko", { width: 1280, height: 800 }], ["en", { width: 1280, height: 800 }], ["zh", { width: 390, height: 844 }]]) {
  const tag = lang + (vp.width < 500 ? "-mobile" : "");
  const page = await browser.newPage({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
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
  if (!(await search.isVisible().catch(() => false))) { await page.locator(".map-modal button", { hasText: /Directory|目录|목록/ }).first().click().catch(() => {}); await page.waitForTimeout(500); }
  for (const [q, noteRe] of TARGETS[lang]) {
    await search.fill(q);
    await page.waitForTimeout(500);
    await page.locator(".map-directory li button").first().click().catch(() => {});
    await page.waitForTimeout(1200);
    const det = await page.locator(".map-detail").innerText().catch(() => "");
    const ok = det.includes(q) && noteRe.test(det) && !/未命名建筑|미명명 건물|Unnamed building|No FAQ/.test(det);
    check(tag + ": " + q + " detail", ok, det);
    if (lang === "en") check(tag + ": " + q + " location note is English", !/[\u4e00-\u9fff]/.test(await page.locator(".map-location-note").first().innerText().catch(() => "x")));
    if (vp.width < 500) { await page.locator(".map-detail button", { hasText: "×" }).first().click().catch(() => {}); await page.waitForTimeout(400); }
    if (!(await search.isVisible().catch(() => false))) { await page.locator(".map-modal button", { hasText: /Directory|目录|목록/ }).first().click().catch(() => {}); await page.waitForTimeout(400); }
  }
  const pills = await page.evaluate(() => [...document.querySelectorAll("[data-osm-id]")].map((n) => n.dataset.osmId));
  check(tag + ": reserved outlines have no FAQ pill", !pills.some((id) => ["1061922824", "1062066160", "1035936806"].includes(id)), pills.join(","));
  await page.screenshot({ path: "/workspace/kyungnam-faq-map-fill-research/" + (LIVE ? "live-" : "local-") + tag + ".png" });
  check(tag + ": 0 console errors / page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}
await browser.close();
server?.close();
const fail = results.filter((r) => !r.ok);
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name + (r.ok ? "" : " :: " + r.detail));
console.log(results.length - fail.length + "/" + results.length + " passed");
process.exit(fail.length ? 1 : 0);
