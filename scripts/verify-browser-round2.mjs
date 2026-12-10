// Standalone browser check (the Playwright test runner hangs on some boxes): node scripts/verify-browser-round2.mjs [BASE_URL]
import { chromium } from "playwright";
const BASE = process.argv[2] || "http://127.0.0.1:4310/";
const LIVE = /github\.io|vercel\.app/.test(BASE);
const AI_HOST = /kyungnam-faq-zhipu-relay\.vercel\.app\/api\/ask/i;
const browser = await chromium.launch({ channel: "chrome", args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const CORS = { "access-control-allow-origin": "*" };
async function mk(w, h, handler) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", hasTouch: w < 600 });
  const page = await ctx.newPage();
  const errors = [], posts = [];
  page.on("pageerror", (e) => errors.push("pageerror " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/ReadPixels|GPU stall/.test(m.text())) errors.push(m.text()); });
  if (handler) await page.route(AI_HOST, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "access-control-allow-headers": "content-type" } });
    const body = JSON.parse(req.postData() || "{}");
    posts.push(body);
    return handler(route, body, posts.length);
  });
  await page.goto(BASE);
  return { page, errors, posts, ctx };
}
const nd = (route, lines, delay = 0) => new Promise((r) => setTimeout(r, delay)).then(() => route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/x-ndjson" }, body: lines.map((l) => JSON.stringify(l)).join("\n") + "\n" }));
async function ask(page, q) { await page.locator("#input").fill(q); await page.keyboard.press("Enter"); }
const last = (page) => page.locator("#thread .card").last();
const txt = async (page) => await last(page).innerText();

for (const [name, w, h] of [["desktop", 1280, 800], ["mobile", 390, 800]]) {
  // streaming + cache + preview
  let s = await mk(w, h, (route, body) => body.mode === "translate"
    ? route.fulfill({ status: 500, headers: CORS, body: "{}" })
    : nd(route, [{ d: "流式" }, { d: "回答" }, { done: true, model: "m" }], 1200));
  await ask(s.page, "校内有没有可以打印论文的地方");
  await s.page.waitForTimeout(300);
  ok(/AI|最接近/.test(await txt(s.page)) || (await s.page.locator(".ai-loading").count()) > 0, `${name} pending state shown`);
  const hadPreview = (await s.page.locator(".ai-preview").count()) > 0;
  await s.page.waitForFunction(() => /流式回答/.test(document.querySelector("#thread").innerText), null, { timeout: 8000 });
  ok(true, `${name} streamed answer rendered (preview shown while pending: ${hadPreview})`);
  ok(s.posts[0].stream === true, `${name} request asked for stream`);
  await s.page.reload();
  await ask(s.page, "校内有没有可以打印论文的地方");
  await s.page.waitForFunction(() => /流式回答/.test(document.querySelector("#thread").innerText), null, { timeout: 8000 });
  ok(s.posts.length === 1 || s.posts[0].context.length === 0, `${name} repeated FAQ-grounded question after reload served from cache (posts=${s.posts.length}, ctx=${s.posts[0].context.length})`);
  ok(s.errors.length === 0, `${name} no console errors ${s.errors.join("|")}`);
  await s.ctx.close();

  // stream failure -> automatic plain retry
  s = await mk(w, h, (route, body, n) => n === 1 ? route.fulfill({ status: 502, headers: CORS, body: "{}" })
    : route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ answer: "重试成功" }) }));
  await ask(s.page, "校内有没有可以打印论文的地方");
  await s.page.waitForFunction(() => /重试成功/.test(document.querySelector("#thread").innerText), null, { timeout: 8000 });
  ok(s.posts.length === 2 && s.posts[1].stream !== true, `${name} auto retry after failed first attempt`);
  await s.ctx.close();

  // out of scope: no relay call
  s = await mk(w, h, (route) => route.fulfill({ status: 500, headers: CORS, body: "{}" }));
  await ask(s.page, "今天三星股票会涨吗？");
  await s.page.waitForTimeout(400);
  const t1 = await txt(s.page);
  ok(t1.includes("超出本站范围") && s.posts.length === 0, `${name} out-of-scope answered locally, no relay call`);
  await ask(s.page, "삼성전자 주식 오를까요");
  await s.page.waitForTimeout(300);
  ok((await txt(s.page)).includes("범위를 벗어납니다") && s.posts.length === 0, `${name} KO out-of-scope in KO`);
  await s.ctx.close();

  // answer language follows the question
  s = await mk(w, h, (route) => route.fulfill({ status: 500, headers: CORS, body: "{}" }));
  await ask(s.page, "등록금 납부 기간은 언제예요?");
  await s.page.waitForTimeout(300);
  const ko = await txt(s.page);
  ok(/등록금납입통지서/.test(ko) && !/学费缴纳通知书/.test(ko), `${name} Korean question in zh UI -> Korean answer`);
  await s.page.locator("#btn-ko").click();
  await ask(s.page, "什么时候选课？");
  await s.page.waitForTimeout(300);
  ok(/[\u4e00-\u9fff]{6}/.test(await txt(s.page)), `${name} Chinese question in ko UI -> Chinese answer`);
  await s.ctx.close();

  // tuition, badge, tel link, notes
  s = await mk(w, h, (route) => route.fulfill({ status: 500, headers: CORS, body: "{}" }));
  ok((await s.page.locator(".examples button").nth(2).innerText()).endsWith("？"), `${name} example has ？`);
  ok((await s.page.locator("#title").innerText()).replace(/\s+/g, "") === "院系教务与生活问答机器人" && !/院系教务 与生活/.test(await s.page.locator("#title").innerText()), `${name} title spacing`);
  await ask(s.page, "学费多少？一学期要交多少钱");
  await s.page.waitForTimeout(300);
  const tu = await txt(s.page);
  ok(tu.includes("academyinfo") || (await last(s.page).locator("a[href*='academyinfo']").count()) > 0, `${name} tuition FAQ with official link`);
  ok(!/未核实/.test(tu) && !/确认日\s*未确认/.test(tu), `${name} no 未核实/确认日未确认 on FAQ with official link`);
  ok(/55-249-2475/.test(tu) && (await last(s.page).locator("a.tel-link").count()) > 0, `${name} tel link present`);
  await ask(s.page, "宿舍怎么申请？");
  await s.page.waitForTimeout(300);
  const dorm = await txt(s.page);
  ok(!/军事<男>/.test(dorm) && !/随时招生 ·/.test(dorm), `${name} dorm answer has no raw tag line`);
  await ask(s.page, "图书馆怎么使用？");
  await s.page.waitForTimeout(300);
  ok(!/休Place/.test(await txt(s.page)), `${name} library answer fixed`);
  // search no result
  await s.page.locator("#faq-search-input").fill("zzqqxx不存在");
  await s.page.waitForTimeout(250);
  ok((await s.page.locator("#faq-search-results").innerText()).includes("没有找到"), `${name} search no-match shows empty message`);
  await s.page.locator("#faq-search-input").press("Escape");
  ok((await s.page.locator("#faq-search-input").inputValue()) === "", `${name} Esc clears search`);
  await s.page.locator("#input").fill("abc");
  await s.page.locator("#input").press("Escape");
  ok((await s.page.locator("#input").inputValue()) === "", `${name} Esc clears input`);
  await s.ctx.close();

  // EN translation
  const TR = "Apply for the dormitory online in early January. Call 055-249-2495 for questions.";
  s = await mk(w, h, (route, body) => body.mode === "translate"
    ? route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ answer: body.text.replace(/[^\d\-\s\/:.,~()（），。https?:\w]/g, " ") + " " + TR }) })
    : route.fulfill({ status: 500, headers: CORS, body: "{}" }));
  await s.page.locator("#btn-en").click();
  await ask(s.page, "how do I apply for the dormitory");
  await s.page.waitForTimeout(1200);
  const en = await txt(s.page);
  ok(s.posts.some((p) => p.mode === "translate"), `${name} EN match requested a translation`);
  ok(/Official English page:/.test(en) && (await last(s.page).locator("a[href*='/en/7492/']").count()) === 1, `${name} EN links the official English page`);
  // a mocked translation that drops numbers is rejected -> Chinese stays
  ok(/(Chinese|中文|宿舍)/.test(en), `${name} unverified translation falls back to Chinese (${en.slice(0, 60).replace(/\n/g, " ")})`);
  await s.ctx.close();
  // a verified (streamed) translation is shown with the note and a toggle back to the Chinese original
  s = await mk(w, h, (route, body) => body.mode === "translate"
    ? nd(route, [{ d: "Official notice: " }, { d: body.text.replace(/[\u4e00-\u9fff\uff08\uff09\uff0c\u3002\uff1b\uff1a\u3001\u201c\u201d\uff1f\uff01\u00b7]/g, " ") }, { done: true, model: "m" }])
    : route.fulfill({ status: 500, headers: CORS, body: "{}" }));
  await s.page.locator("#btn-en").click();
  await ask(s.page, "how do I apply for the dormitory");
  await s.page.waitForFunction(() => /Machine-translated/.test(document.querySelector("#thread").innerText), null, { timeout: 8000 });
  ok(/Official notice:/.test(await txt(s.page)) && /Show Chinese original/.test(await txt(s.page)), `${name} verified translation shown with note + toggle`);
  await s.page.locator(".tr-toggle").click();
  ok(/汉马生活馆/.test(await txt(s.page)) && /Show English translation/.test(await txt(s.page)), `${name} toggle shows the Chinese original`);
  await s.ctx.close();
  s = await mk(w, h, (route, body) => body.mode === "translate"
    ? route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ answer: "Mock translation that keeps nothing important at all here" }) })
    : route.fulfill({ status: 500, headers: CORS, body: "{}" }));
  await s.page.locator("#btn-en").click();
  await ask(s.page, "where is the library");
  await s.page.waitForTimeout(800);
  ok(!/Machine-translated/.test(await txt(s.page)), `${name} bad translation never shown as English`);
  await s.ctx.close();
}

// map (mobile + desktop)
for (const [name, w, h] of [["mobile", 390, 844], ["desktop", 1280, 800]]) {
  const s = await mk(w, h, null);
  await s.page.locator("#btn-map").click();
  await s.page.waitForSelector(".map-toolbar", { timeout: 20000 });
  await s.page.waitForTimeout(3500);
  const info = await s.page.evaluate(() => ({ h: document.querySelector(".map-toolbar").getBoundingClientRect().height, labels: [...document.querySelectorAll(".map-labels *")].map((e) => e.textContent) }));
  ok(!info.labels.some((l) => /未命名|미명명/.test(l)), `${name} map has no 未命名建筑 labels`);
  if (w < 600) {
    ok(info.h <= 50, `${name} map toolbar is one row (${info.h}px)`);
    await s.page.locator("[data-map-action='more']").click();
    await s.page.waitForTimeout(300);
    ok(await s.page.locator("[data-map-action='zoom-in']").isVisible(), `${name} 更多 opens the hidden controls`);
  }
  await s.ctx.close();
}
await browser.close();
console.log(fails ? `${fails} FAILED` : "ALL PASS");
process.exit(fails ? 1 : 0);
