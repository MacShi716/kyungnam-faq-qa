#!/usr/bin/env node
/** Headless Chrome checks for the 2026-12-12 second-retest fixes (8 items; plain node).
 *  node scripts/verify-qa-1212-retest2.mjs          local copy, relay mocked
 *  node scripts/verify-qa-1212-retest2.mjs --live   live GitHub Pages + real relay */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 4206; // avoid 4190-4199 and 4201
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
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail: String(detail).replace(/\s+/g, " ").slice(0, 320) });
const HAN = /[\u3400-\u9fff]/, HANGUL = /[\uac00-\ud7a3]/;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const posts = [];
page.on("pageerror", (e) => console.log("PAGEERR", e.message));
if (!LIVE) {
  await page.route("**/api/ask", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
    let p = {}; try { p = JSON.parse(route.request().postData() || "{}"); } catch {}
    posts.push(p);
    const q = String(p.question || "");
    let ans = p.lang === "ko" ? "모의 답변입니다." : p.lang === "en" ? "Mock answer." : "这是模拟回答。";
    let delay = 0;
    if (/requirements/i.test(q)) ans = "For校内奖学金, the selection is based on the scholarship rules. For 国家奖学金, apply each semester. Contact:校内奖学金 055-249-2033, 国家奖学金 2035, 校外奖学金及学费贷款 2036.";
    else if (/好吃的餐厅/.test(q)) ans = "学校附近有很多好吃的餐厅，比如韩式烤肉店、寿司店和咖啡厅。可以去看看。";
    else if (/校车/.test(q)) ans = "官方 FAQ 没有提到校车信息，也没有提供去市区乘坐的公交线路。";
    else if (/vacation/i.test(q)) ans = "Hanma Life Hall and Hanma Residence Hall stay open in vacation per the FAQ.";
    else if (/慢一点/.test(q)) { ans = "这是慢回答。"; delay = 6000; }
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ answer: ans }) });
  });
} else {
  page.on("request", (r) => { if (r.url().includes("/api/ask") && r.method() === "POST") { try { posts.push(JSON.parse(r.postData() || "{}")); } catch {} } });
}
const lastCard = () => page.locator("#thread .card:not(.user)").last();
const answerText = async () => { const c = lastCard(); const b = c.locator(".answer-body, .ai-stream").first(); return (await b.count()) ? b.innerText() : c.innerText(); };
const userCards = () => page.locator("#thread .card.user").count();
const sendIdle = () => page.waitForFunction(() => { const b = document.getElementById("btn-send"); return b && !b.classList.contains("busy"); }, null, { timeout: 30000 }).catch(() => {});
const ask = async (text, wait = 400) => { await sendIdle(); await page.fill("#input", text); await page.click("#btn-send"); await page.waitForTimeout(wait); };
const waitDone = async (ms) => { await page.waitForFunction(() => { const els = document.querySelectorAll("#thread .card:not(.user)"); const el = els[els.length - 1]; return el && !el.querySelector(".ai-stream") && !el.querySelector(".ai-loading") && el.querySelector(".badge"); }, null, { timeout: ms }).catch(() => {}); await page.waitForTimeout(300); return answerText(); };
const lang = async (l) => { await page.click("#btn-" + l); await page.waitForTimeout(250); };
const clear = async () => { await sendIdle(); await page.click("#btn-clear"); await page.waitForTimeout(500); };
const OFFICIAL = /引自官方页面|공식 페이지 인용|From an official page/;
const AI_MS = LIVE ? 30000 : 5000;
await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(1000);
console.log("title", await page.title(), await page.locator("#btn-en").count());

// 1: tuition follow-up (en x3, ko x3, zh x1)
for (const [l, q1, q2, n] of [["en", "When do I pay tuition?", "And how do I apply?", 3], ["ko", "등록금은 언제 내요?", "그럼 어떻게 신청해요?", 3], ["zh", "学费什么时候交", "那怎么申请？", 1]]) {
  for (let i = 0; i < n; i++) {
    await lang(l); await clear();
    await ask(q1, 600); await waitDone(AI_MS);
    posts.length = 0;
    await ask(q2, 300);
    const t = await waitDone(AI_MS);
    const p = posts.at(-1) || {};
    const ctxOk = p.lang === l && (p.context || [])[0] && p.context[0].id === "F08" && (p.context || []).length <= 3 && (l !== "en" || !(p.context || []).some((c) => HAN.test(c.answer)));
    const noAdmission = !/admission|application form|入学申请|招生|입학/i.test(t);
    const steps = !LIVE || (l === "en" ? /bill|invoice|pay|bank|virtual account|student information/i : l === "ko" ? /고지서|은행|가상계좌|납부 방법|출력|학생정보/ : /通知书|银行|虚拟账户|缴纳/).test(t);
    check("1 tuition follow-up [" + l + "] #" + (i + 1), ctxOk && noAdmission && steps && !OFFICIAL.test(t), "ctx=" + (p.context || []).map((c) => c.id).join(",") + " :: " + t);
  }
}
// 2: English scholarship follow-up x3: English only
for (let i = 0; i < 3; i++) {
  await lang("en"); await clear();
  await ask("What scholarships can I apply for?", 600); await waitDone(AI_MS);
  posts.length = 0;
  await ask("What are the requirements?", 300);
  const t = await waitDone(AI_MS);
  const p = posts.at(-1) || {};
  const leak = HAN.test(JSON.stringify(p.context || [])) || HAN.test(JSON.stringify(p.history || []));
  check("2 EN scholarship follow-up no Chinese #" + (i + 1), !HAN.test(t) && !leak && t.length > 20, "payloadHan=" + leak + " :: " + t);
}
// 3: send while replying
await lang("zh"); await clear();
const before = await userCards();
await page.fill("#input", LIVE ? "留学生在韩国生活要注意哪些事情？请详细说明（" + Date.now() % 10000 + "）" : "慢一点回答我"); await page.click("#btn-send");
await page.waitForTimeout(LIVE ? 1000 : 1300);
const replyingNow = await page.evaluate(() => !!document.querySelector("#thread .card:not(.user) .ai-loading, #thread .card:not(.user) .ai-stream"));
await page.fill("#input", "图书馆几点关门？");
const busyAtClick = await page.evaluate(() => { const busy = !!document.querySelector("#thread .ai-loading, #thread .ai-stream"); document.getElementById("btn-send").click(); return busy; });
await page.waitForTimeout(300);
const st = await page.evaluate(() => { const b = document.getElementById("btn-send"); const h = document.getElementById("send-hint"); return { label: b.textContent, busy: b.classList.contains("busy"), hint: h && !h.hidden ? h.textContent : "", input: document.getElementById("input").value }; });
const afterBlocked = await userCards();
check("3 send while replying: grey button + hint, text kept", (LIVE && !busyAtClick) || (st.busy && st.label === "回复中…" && /还在回复/.test(st.hint) && st.input === "图书馆几点关门？" && afterBlocked === before + 1), JSON.stringify(st) + " replying=" + replyingNow + " busyAtClick=" + busyAtClick + " cards " + before + "→" + afterBlocked);
await page.screenshot({ path: "/workspace/qa/kyungnam-faq/2026-12-12-retest2-fix/" + (LIVE ? "live" : "local") + "-send-busy.png" });
await waitDone(AI_MS); await sendIdle();
const st2 = await page.evaluate(() => { const b = document.getElementById("btn-send"); const h = document.getElementById("send-hint"); return { label: b.textContent, busy: b.classList.contains("busy"), hintShown: !!(h && !h.hidden) }; });
await page.click("#btn-send"); await page.waitForTimeout(800);
check("3 after reply: button back to 发送 and the kept text sends", !st2.busy && st2.label === "发送" && !st2.hintShown && (await userCards()) === before + 2, JSON.stringify(st2));
for (const [l, label] of [["ko", "답변 중…"], ["en", "Replying…"]]) {
  await lang(l); await clear();
  await page.fill("#input", LIVE ? (l === "ko" ? "기숙사에서 반려동물 키울 수 있어요?" : "Can I keep a pet in the dorm?") : "慢一点回答我"); await page.click("#btn-send"); await page.waitForTimeout(500);
  const lb = await page.evaluate(() => document.getElementById("btn-send").textContent);
  check("3 busy label [" + l + "]", lb === label || !LIVE && false, lb);
  await waitDone(AI_MS);
}
// 4: zh restaurants
for (let i = 0; i < (LIVE ? 2 : 1); i++) {
  await lang("zh"); await clear();
  await ask("学校附近有什么好吃的餐厅推荐？", 300);
  const t = await waitDone(AI_MS);
  check("4 zh restaurants honest #" + (i + 1), !/烤肉|寿司|炸鸡|很多好吃/.test(t) && /没有收录|没有提到|未收录/.test(t) && !OFFICIAL.test(t), t);
}
// 5: shuttle + bus
for (const [l, q, re] of [["zh", "有没有校车？去市区坐几路公交？", /马山站|20、21/], ["ko", "셔틀버스 있어요? 시내는 몇 번 버스 타요?", /마산역/], ["en", "Is there a campus shuttle? Which bus goes downtown?", /Masan|마산역/]]) {
  await lang(l); await clear();
  await ask(q, 300);
  const t = await waitDone(AI_MS);
  check("5 shuttle+bus [" + l + "]", re.test(t) && /20/.test(t) && !/没有提供[^。]{0,10}公交|公交[^。]{0,16}(没有|未)(提到|写明|收录)|no (city )?bus (routes|lines)|bus(es)?[^.]{0,50}not (specified|mentioned|listed)/i.test(t), t);
}
// 6: Korean scholarship follow-up timing
const times = [];
for (let i = 0; i < (LIVE ? 3 : 1); i++) {
  await lang("ko"); await clear();
  await ask("장학금 뭐가 있어요?", 600); await waitDone(AI_MS);
  posts.length = 0;
  const t0 = Date.now();
  await ask("조건은요?", 0);
  const t = await waitDone(AI_MS);
  const ms = Date.now() - t0; times.push(ms);
  const p = posts.at(-1) || {};
  check("6 KO scholarship follow-up time #" + (i + 1), ms < 15000 && HANGUL.test(t) && (p.context || []).length <= 3 && (p.history || []).length <= 2, ms + "ms ctx=" + (p.context || []).length + " hist=" + (p.history || []).length + " :: " + t);
}
// 7: scholarship wording
for (const [l, q, bad] of [["zh", "有哪些奖学金可以申请？", /奖学生/], ["ko", "장학금은 어떻게 신청해요?", /교내 장학생/]]) {
  await lang(l); await clear(); await ask(q, 600);
  const t = await answerText();
  check("7 scholarship wording [" + l + "]", !bad.test(t) && OFFICIAL.test(await lastCard().innerText()), t);
}
// 8: dorm names in English
await lang("en"); await clear(); await ask("How do I apply for the dorm?", 900);
let t8 = await answerText();
for (let i = 0; i < 20 && /Translating/.test(await lastCard().innerText()); i++) { await page.waitForTimeout(500); t8 = await answerText(); }
check("8 EN dorm static answer: Hanma Dormitory only", /Hanma Dormitory/.test(t8) && !/Life Hall|Residence Hall|Living Hall|Haneul/.test(t8), t8);
await clear(); await ask("Is the dorm open during vacation?", 300);
t8 = await waitDone(AI_MS);
check("8 EN dorm AI answer: no Life/Residence Hall", !/Life Hall|Residence Hall|Living Hall|Haneul/.test(t8), t8);
await browser.close();
if (server) server.close();
let fail = 0;
for (const r of results) { if (!r.ok) fail++; console.log((r.ok ? "PASS " : "FAIL ") + r.name + "  :: " + (r.ok ? r.detail.slice(0, 160) : r.detail)); }
console.log("KO follow-up times(ms): " + times.join(", "));
console.log(fail ? fail + " FAILED of " + results.length : "ALL PASS (" + results.length + ")");
process.exit(fail ? 1 : 0);
