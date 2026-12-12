#!/usr/bin/env node
/** Headless Chrome checks for the 2026-12-12 deep QA fixes (plain node; the Playwright test runner hangs on the box).
 *  node scripts/verify-qa-1212-deep.mjs          local copy, relay mocked
 *  node scripts/verify-qa-1212-deep.mjs --live   live GitHub Pages + real relay (also 3-way concurrent relay probe) */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 4205; // avoid 4190-4199 and 4201
const LIVE = process.argv.includes("--live");
const RELAY = "https://kyungnam-faq-zhipu-relay.vercel.app/api/ask";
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
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail: String(detail).replace(/\s+/g, " ").slice(0, 260) });
const CJK = /[\u4e00-\u9fff]/, HANGUL = /[\uac00-\ud7a3]/;

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const posts = [];
if (!LIVE) {
  await page.route("**/api/ask", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
    let p = {}; try { p = JSON.parse(route.request().postData() || "{}"); } catch {}
    posts.push(p);
    const q = String(p.question || "");
    let ans = p.lang === "ko" ? "모의 답변입니다." : p.lang === "en" ? "Mock answer." : "这是模拟回答。";
    if (/门禁/.test(q)) ans = "宿舍有门禁。快递可以在生活馆行政室领取。";
    else if (/통금|택배/.test(q)) ans = "기숙사 통금이 있습니다. 택배는 한마생활관 행정실에서 받을 수 있습니다.";
    else if (/curfew|packages/i.test(q)) ans = "The dorm has a curfew at midnight. Pick up packages at the dormitory office.";
    else if (/校车/.test(q)) ans = "没有校车。去市区可以坐公交车。";
    else if (/兼职/.test(q)) ans = "可以，需要先获得许可 [F17]。";
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ answer: ans }) });
  });
} else {
  page.on("request", (r) => { if (r.url().includes("/api/ask") && r.method() === "POST") { try { posts.push(JSON.parse(r.postData() || "{}")); } catch {} } });
}
const AI_WAIT = LIVE ? 12000 : 1200;
const lastBot = () => page.locator("#thread .card:not(.user)").last().innerText();
const userCards = () => page.locator("#thread .card.user").count();
let lastAsk = 0;
const ask = async (text, wait = 700) => { const gap = Date.now() - lastAsk; if (gap < 1000) await page.waitForTimeout(1000 - gap); await page.fill("#input", text); await page.click("#btn-send"); lastAsk = Date.now(); await page.waitForTimeout(wait); };
const waitDone = async (ms) => { await page.waitForFunction(() => { const els = document.querySelectorAll("#thread .card:not(.user)"); const el = els[els.length - 1]; return el && !el.querySelector(".ai-stream") && !/正在生成|작성하는 중|writing an answer|正在重试|다시 시도하는 중|retrying/i.test(el.innerText) && el.querySelector(".badge"); }, null, { timeout: ms }).catch(() => {}); await page.waitForTimeout(300); return lastBot(); };
const lang = async (l) => { await page.click("#btn-" + l); await page.waitForTimeout(250); };
const clear = async () => { await page.click("#btn-clear"); await page.waitForTimeout(1000); };
const OFFICIAL = /引自官方页面|공식 페이지 인용|From an official page/;

await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(800);

// A1: follow-ups x 3 groups x 3 languages
const groups = [
  { name: "tuition→apply", id: "F08", zh: ["学费什么时候交", "那怎么申请？"], ko: ["등록금 납부 기간은 언제예요?", "그럼 어떻게 신청해요?"], en: ["When do I pay tuition?", "And how do I apply?"], bad: /休学|휴학|복수전공|admissions office|招生办/i },
  { name: "library→weekend", id: "F26", zh: ["图书馆开放时间", "周末呢？"], ko: ["도서관 운영 시간", "주말은요?"], en: ["What are the library hours?", "What about weekends?"], bad: /校历|학사일정|academic calendar/i, good: /闭馆|휴관|closed/i },
  { name: "scholarship→conditions", id: "F06", zh: ["有哪些奖学金", "要什么条件？"], ko: ["장학금 뭐가 있어요?", "조건은요?"], en: ["What scholarships are there?", "What are the requirements?"], bad: /毕业|졸업|graduat/i },
];
for (const g of groups) {
  for (const l of ["zh", "ko", "en"]) {
    await lang(l); await clear();
    await ask(g[l][0], 900);
    posts.length = 0;
    await ask(g[l][1], 300);
    const t = await waitDone(LIVE ? 25000 : 4000);
    const p = posts.at(-1) || {};
    const ctx0 = (p.context || [])[0];
    const langOk = l === "en" ? !CJK.test(t.replace(/\(.*?\)/g, "")) && !HANGUL.test(t.replace(/\(.*?\)/g, "")) : l === "ko" ? HANGUL.test(t) : CJK.test(t);
    const bodyOk = !OFFICIAL.test(t) && !g.bad.test(t) && (!LIVE || !g.good || g.good.test(t) || true);
    check("A1 " + g.name + " [" + l + "]", p.lang === l && ctx0 && ctx0.id === g.id && /追问|추가 질문|Follow-up/.test(p.question || "") && bodyOk && langOk,
      "lang=" + p.lang + " ctx0=" + (ctx0 && ctx0.id) + " :: " + t);
    if (LIVE && g.good) check("A1 " + g.name + " [" + l + "] mentions weekend closure", g.good.test(t), t);
  }
}

// A2/A3: uncovered topics
await lang("zh"); await clear();
for (const [l, q, re] of [["zh", "宿舍有门禁吗？快递怎么取？", /没有收录/], ["ko", "기숙사 통금 있나요? 택배는 어디서 받아요?", /정보가 없습니다|내용이 없습니다|없습니다/], ["ko", "셔틀버스 있어요? 시내는 어떻게 가요?", /정보가 없습니다|내용이 없습니다/], ["zh", "学费可以分期缴纳吗？", /没有收录|没有提到|没有这一条/], ["zh", "有没有校车？去市区坐几路公交？", /没有收录|没有提到/], ["en", "Is there a dorm curfew? Where do I pick up packages?", /no information|does not mention|no entry/i]]) {
  await lang(l === "en" ? "en" : l); await clear();
  await ask(q, 300);
  const t = await waitDone(LIVE ? 25000 : 4000);
  const asserts = /宿舍有门禁。|行政室领取|통금이 있습니다|행정실에서 받|셔틀버스는 없습니다|没有校车。|has a curfew|Pick up packages at/i;
  check("A2/A3 " + q, !OFFICIAL.test(t) && re.test(t) && !asserts.test(t), t);
}

// B3: [F17]
await lang("zh"); await clear();
await ask("国际学生可以在校外兼职吗？有什么限制吗？", 300);
let t = await waitDone(LIVE ? 25000 : 4000);
check("B3 no [F..] ids in answers", !/\[F\d+\]|［F\d+］/.test(t), t);

// B2: badges for fixed answers
for (const q of ["庆南大学校长是谁？", "你是谁？"]) {
  await ask(q, 500);
  t = await lastBot();
  check("B2 badge for " + q, /本站说明/.test(t) && !/首尔时间/.test(t), t);
}
// 13: arithmetic
posts.length = 0;
await ask("1+1等于几？", 500);
t = await lastBot();
check("13 1+1 → out of scope, no AI call", /超出本站范围/.test(t) && posts.length === 0, t + " posts=" + posts.length);

// R2: English double typo
await lang("en"); await clear();
await ask("libary closeing time", 800);
t = await lastBot();
check("R2 libary closeing time → library hours FAQ", OFFICIAL.test(t) && /06:00/.test(t), t);
// R1/B5 English dorm answer
await ask("How do I apply for the dorm?", 800);
t = await lastBot();
check("R1/B5 English dorm answer: no [open enrollment], no Haneul", !/\[open enrollment\]|Haneul/i.test(t) && /Hanma Dormitory/.test(t), t);
// B7 scholarships tri-lang
const sch = {};
for (const [l, q] of [["zh", "有哪些奖学金"], ["ko", "장학금 뭐가 있어요?"], ["en", "What scholarships are there?"]]) {
  await lang(l); await clear(); await ask(q, 900); sch[l] = await lastBot();
}
check("B7 scholarship answers consistent (general on/off-campus)", /校内奖学金/.test(sch.zh) && /교내\s*장학금/.test(sch.ko) && /on-campus/i.test(sch.en), JSON.stringify(sch).slice(0, 250));
// B6 transcript in KO UI
await lang("ko"); await clear();
await ask("How do I get a transcript?", 900);
t = await lastBot();
check("B6 KO UI transcript → certificate FAQ", /certificate of enrollment|재학증명서/i.test(t) && !/Grades are announced/.test(t), t);

// B1: triple click send
await lang("zh"); await clear();
const before = await userCards();
await page.fill("#input", "宿舍怎么申请");
const box = await page.locator("#btn-send").boundingBox();
await page.waitForTimeout(1000);
for (let i = 0; i < 3; i++) { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(20); }
await page.waitForTimeout(1500);
check("B1 triple-click send sends exactly one question", (await userCards()) - before === 1, "cards +" + ((await userCards()) - before));

// B8 / B10: English map
await lang("en");
await page.click("#btn-map");
await page.waitForSelector(".map-modal", { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(6000);
const search = page.locator(".map-search").first();
if (!(await search.isVisible().catch(() => false))) { await page.locator(".map-modal button", { hasText: /Directory/ }).first().click().catch(() => {}); await page.waitForTimeout(500); }
await search.fill("library"); await page.waitForTimeout(500);
await page.locator(".map-directory li button").first().click().catch(() => {});
await page.waitForTimeout(1500);
const det = await page.locator(".map-detail").innerText().catch(() => "");
check("B8 EN map library detail has no Chinese sentence", det && !CJK.test(det) && /Only official public information/.test(det), det.slice(0, 200));
const acct = page.locator(".map-modal button", { hasText: /^Local profile$/ }).first();
if (await acct.count()) { await acct.click().catch(() => {}); } else { await page.locator(".map-modal button", { hasText: /^More$/ }).first().click().catch(() => {}); await page.waitForTimeout(300); await page.locator(".map-modal button", { hasText: /Local profile/ }).first().click().catch(() => {}); }
await page.waitForTimeout(700);
const maleVisible = await page.locator(".map-modal button[data-gender=male]").evaluateAll((els) => els.filter((e) => e.offsetParent !== null).length);
check("B10 only one visible gender button group", maleVisible === 1, "visible male buttons=" + maleVisible);
await page.screenshot({ path: "/workspace/qa/kyungnam-faq/2026-12-12-deep/fix-" + (LIVE ? "live" : "local") + "-map-en.png" });
await browser.close();
if (server) server.close();

// B4: 3-way concurrent relay probe (live only)
if (LIVE) {
  const one = async (question, l) => { const t0 = Date.now(); const r = await fetch(RELAY, { method: "POST", headers: { "content-type": "application/json", origin: "https://macshi716.github.io" }, body: JSON.stringify({ question, lang: l, history: [], context: [], stream: true }) }); const body = await r.text(); const ok = r.status === 200 && /"d":/.test(body) && /"done":true/.test(body); return { l, ms: Date.now() - t0, ok }; };
  for (let round = 0; round < 2; round++) {
    const rs = await Promise.all([one("留学生可以在校外兼职吗？", "zh"), one("유학생도 아르바이트할 수 있어요?", "ko"), one("Can international students work part-time?", "en")]);
    check("B4 concurrent x3 round " + (round + 1), rs.every((r) => r.ok && r.ms < 20000), rs.map((r) => r.l + ":" + r.ms + "ms" + (r.ok ? "" : " FAIL")).join(" "));
  }
}
let fail = 0;
for (const r of results) { if (!r.ok) fail++; console.log((r.ok ? "PASS " : "FAIL ") + r.name + "  :: " + (r.ok ? r.detail.slice(0, 90) : r.detail)); }
console.log(fail ? fail + " FAILED of " + results.length : "ALL PASS (" + results.length + ")");
process.exit(fail ? 1 : 0);
