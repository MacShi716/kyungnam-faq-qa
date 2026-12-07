#!/usr/bin/env node
import fs from "node:fs";

const path = new URL("../index.html", import.meta.url);
let html = fs.readFileSync(path, "utf8");

const css = `
.faq-hero {
  margin: 0.65rem 0 0.35rem;
  padding: 0.85rem 0.95rem 0.95rem;
  border-radius: 1rem;
  border: 1px solid var(--line);
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  box-shadow: 0 10px 28px color-mix(in srgb, var(--ink) 6%, transparent);
}
.faq-search-label {
  display: block;
  font-size: 0.92rem;
  font-weight: 600;
  margin-bottom: 0.45rem;
  color: var(--ink);
}
.faq-search-input {
  width: 100%;
  box-sizing: border-box;
  font: inherit;
  font-size: 1.05rem;
  padding: 0.72rem 0.85rem;
  border-radius: 0.85rem;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}
.faq-search-input:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 55%, transparent);
  outline-offset: 2px;
}
.faq-search-results {
  list-style: none;
  margin: 0.55rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.faq-search-results[hidden] { display: none !important; }
.faq-search-hit {
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--surface) 96%, var(--accent) 4%);
  overflow: hidden;
}
.faq-search-hit summary {
  cursor: pointer;
  padding: 0.55rem 0.65rem;
  font-weight: 600;
  list-style: none;
}
.faq-search-hit summary::-webkit-details-marker { display: none; }
.faq-search-preview {
  display: block;
  font-weight: 400;
  font-size: 0.86rem;
  color: color-mix(in srgb, var(--ink) 72%, transparent);
  margin-top: 0.2rem;
}
.faq-search-answer {
  padding: 0 0.65rem 0.65rem;
  font-size: 0.9rem;
  line-height: 1.45;
  color: var(--ink);
}
.faq-ask-ai {
  margin-top: 0.55rem;
  width: 100%;
  font: inherit;
  font-weight: 600;
  padding: 0.62rem 0.85rem;
  border-radius: 0.85rem;
  border: 1px dashed color-mix(in srgb, var(--accent) 45%, var(--line));
  background: color-mix(in srgb, var(--surface) 88%, var(--accent) 12%);
  color: var(--ink);
  cursor: pointer;
}
.faq-ask-ai[hidden] { display: none !important; }
.map-lazy {
  margin: 0.35rem 0 0.15rem;
  border-radius: 0.85rem;
  border: 1px solid var(--line);
  padding: 0.35rem 0.55rem 0.55rem;
  background: color-mix(in srgb, var(--surface) 94%, transparent);
}
.map-lazy > summary {
  cursor: pointer;
  font-size: 0.88rem;
  font-weight: 600;
  color: color-mix(in srgb, var(--ink) 80%, transparent);
}
.map-lazy .map-open-btn {
  width: 100%;
  margin-top: 0.45rem;
}
.faq-catalog { margin: 0.5rem 0 1rem; }
.faq-catalog-entry {
  border: 1px solid var(--line);
  border-radius: 0.65rem;
  margin-bottom: 0.35rem;
  padding: 0.35rem 0.55rem;
  background: var(--surface);
}
.faq-catalog-entry.faq-catalog-hit {
  border-color: color-mix(in srgb, var(--accent) 60%, var(--line));
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent);
}
.faq-catalog-body { font-size: 0.88rem; line-height: 1.45; margin-top: 0.35rem; }
.ai-sources {
  margin-top: 0.55rem;
  padding-top: 0.45rem;
  border-top: 1px solid var(--line);
  font-size: 0.86rem;
}
.ai-sources-label { font-weight: 600; margin-bottom: 0.35rem; }
.ai-sources-empty { margin: 0; color: color-mix(in srgb, var(--ink) 70%, transparent); }
.lang-en-btn {
  font: inherit;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.35rem 0.55rem;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}
.lang-en-btn[aria-pressed="true"] {
  background: color-mix(in srgb, var(--accent) 22%, var(--surface));
  border-color: color-mix(in srgb, var(--accent) 40%, var(--line));
}
`;

if (!html.includes(".faq-hero")) {
  html = html.replace(".map-open-btn, .map-faq-btn {", `${css}\n.map-open-btn, .map-faq-btn {`);
}

const heroHtml = `    <section class="faq-hero" id="faq-hero" aria-labelledby="faq-search-label">
      <label class="faq-search-label" id="faq-search-label" for="home-search"></label>
      <input type="search" id="home-search" class="faq-search-input" enterkeyhint="search" autocomplete="off" />
      <ul class="faq-search-results" id="home-search-results" hidden></ul>
      <button type="button" class="faq-ask-ai" id="btn-ask-ai" hidden></button>
    </section>
    <details class="map-lazy" id="map-lazy">
      <summary id="map-lazy-summary"></summary>
      <button type="button" class="map-open-btn" id="btn-map"></button>
    </details>
    <div id="faq-catalog" class="faq-catalog" hidden aria-hidden="true"></div>
`;

if (!html.includes('id="home-search"')) {
  html = html.replace(
    `        <button type="button" class="map-open-btn" id="btn-map"></button>\n      </div>\n    </header>`,
    `      </div>\n    </header>`,
  );
  html = html.replace('<p class="hint" id="hint"></p>', `<p class="hint" id="hint"></p>\n${heroHtml}`);
}

if (!html.includes('id="btn-en"')) {
  html = html.replace(
    '<button type="button" id="btn-zh" data-lang="zh">中文</button>\n        </div>',
    '<button type="button" id="btn-zh" data-lang="zh">中文</button>\n        </div>\n        <button type="button" class="lang-en-btn" id="btn-en" data-lang="en">EN</button>',
  );
}

const i18nMatch = html.match(/const I18N = (\{[\s\S]*?\});\n/);
if (i18nMatch) {
  const obj = JSON.parse(i18nMatch[1]);
  const extra = {
    ko: {
      search_label: "FAQ 먼저 검색",
      search_placeholder: "휴학, 비자, 기숙사… 키워드로 검색",
      ask_ai: "AI에게 물어보기",
      map_lazy: "3D 캠퍼스맵 (필요할 때 열기)",
      ai_sources_label: "참고 FAQ",
      ai_no_faq_source: "이 답변은 공식 FAQ에서 직접 가져온 내용이 아닙니다. 정확한 사항은 학과 사무실에 확인하세요.",
      input: "궁금한 내용을 입력하세요 (한국어 / 中文 / EN)",
    },
    zh: {
      search_label: "先搜 FAQ",
      search_placeholder: "休学、签证、宿舍… 输入关键词搜索",
      ask_ai: "问 AI",
      map_lazy: "3D 校园地图（需要时再打开）",
      ai_sources_label: "参考 FAQ",
      ai_no_faq_source: "此回答并非直接来自官方 FAQ。准确事项请咨询系办公室。",
      input: "请输入你想了解的内容（中文 / 한국어 / EN）",
    },
    en: {
      ...obj.zh,
      title: "Dept. academic & campus Q&A",
      hint: "Answers may be incomplete. Confirm important matters with your department office.",
      clear: "Clear chat",
      search_label: "Search official FAQ first",
      search_placeholder: "Leave of absence, visa, dorm…",
      ask_ai: "Ask AI",
      map_lazy: "3D campus map (open when needed)",
      ai_sources_label: "FAQ sources",
      ai_no_faq_source: "This answer is not taken directly from the official FAQ. Please confirm with the department office.",
      input: "Ask a question (EN / 中文 / 한국어)",
      welcome: "Hi! Search the FAQ above first, or ask AI if nothing fits.",
      welcome_short: "Search above or tap Ask AI.",
    },
  };
  for (const [lang, patch] of Object.entries(extra)) {
    obj[lang] = { ...obj[lang], ...patch };
  }
  obj.en = {
    ...obj.en,
    map: "Map",
    map_view: "View on 3D map",
    map_open: "Open 3D campus map",
    map_loading: "Opening 3D campus map…",
    map_error: "Could not load the map. Check your network and retry.",
    map_retry: "Retry",
    send: "Send",
    copy: "Copy",
    copied: "Copied",
    more: "More",
    less: "Less",
    ai_badge: "AI answer · not verified",
    ai_loading: "AI is writing an answer…",
    ai_error: "Could not fetch an answer right now. Try again or contact the department office.",
    ai_retry: "Retry",
    verified: "Verified FAQ · checked {checked}",
    unverified: "Unverified · confirm with department office",
    ko_original: "(Korean original)",
    related: "You may also ask:",
    suggest: "Did you mean:",
    theme: "Theme",
    guess: "Suggestions",
  };
  const examplesMatch = html.match(/const EXAMPLES = (\{[\s\S]*?\});/);
  let examples = examplesMatch ? JSON.parse(examplesMatch[1]) : { ko: [], zh: [] };
  examples.en = ["When can I apply for leave?", "When is course registration?", "How do I extend my visa?"];
  html = html.replace(/const I18N = \{[\s\S]*?\};\n/, `const I18N = ${JSON.stringify(obj)};\n`);
  html = html.replace(/const EXAMPLES = \{[\s\S]*?\};\n/, `const EXAMPLES = ${JSON.stringify(examples)};\n`);
}

const jsInsert = `
function faqTerms(faq, lang) {
  if (lang === "zh") return faq.terms_zh;
  if (lang === "en") return [...(faq.terms_ko || []), ...(faq.terms_zh || [])];
  return faq.terms_ko;
}
const SEARCH_LIST_MAX = 6;
const SEARCH_LIST_MIN_SCORE = 0.08;
const FAQ_CONTEXT_MIN = 0.12;
const FAQ_CONTEXT_FOR_AI = 4;
function rowScore(row) { return row.score + row.content; }
function answerPreview(faq, lang) {
  const resolved = answerFor(faq, lang);
  const line = (resolved.text || "").split(/\\n/)[0].replace(/\\s+/g, " ").trim();
  if (line.length <= 120) return line;
  return line.slice(0, 117) + "…";
}
function faqContextRows(query, lang) {
  const qLang = lang || detectLang(query);
  return searchFaqs(query, qLang, FAQ_CONTEXT_FOR_AI).filter((r) => rowScore(r) >= FAQ_CONTEXT_MIN);
}
function faqContextPayload(query, lang) {
  return faqContextRows(query, lang).map((r) => ({
    id: r.faq.id,
    question: questionOf(r.faq, uiLang),
    excerpt: answerPreview(r.faq, uiLang),
  }));
}
function resetFaqCatalog() {
  const root = $("faq-catalog");
  if (!root) return;
  root.dataset.built = "0";
  root.innerHTML = "";
  root.hidden = true;
  root.setAttribute("aria-hidden", "true");
}
function ensureFaqCatalog() {
  const root = $("faq-catalog");
  if (!root || root.dataset.built === "1") return;
  root.dataset.built = "1";
  for (const faq of FAQ_DATA) {
    const details = document.createElement("details");
    details.className = "faq-catalog-entry";
    details.id = "faq-entry-" + faq.id;
    const summary = document.createElement("summary");
    summary.textContent = questionOf(faq, uiLang) + " (" + faq.id + ")";
    const body = document.createElement("div");
    body.className = "faq-catalog-body";
    body.innerHTML = linkify(answerFor(faq, uiLang).text);
    details.append(summary, body);
    root.appendChild(details);
  }
}
function scrollToFaqEntry(id) {
  ensureFaqCatalog();
  const el = document.getElementById("faq-entry-" + id);
  const catalog = $("faq-catalog");
  if (!el || !catalog) return;
  catalog.hidden = false;
  catalog.setAttribute("aria-hidden", "false");
  el.open = true;
  el.classList.add("faq-catalog-hit");
  el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
  setTimeout(() => el.classList.remove("faq-catalog-hit"), 1200);
}
function paintHomeSearchChrome() {
  const label = $("faq-search-label");
  const input = $("home-search");
  const ask = $("btn-ask-ai");
  const mapSummary = $("map-lazy-summary");
  if (label) label.textContent = t("search_label");
  if (input) input.placeholder = t("search_placeholder");
  if (ask) ask.textContent = t("ask_ai");
  if (mapSummary) mapSummary.textContent = t("map_lazy");
  if ($("btn-en")) $("btn-en").setAttribute("aria-pressed", uiLang === "en" ? "true" : "false");
}
const homeSearchExpanded = new Set();
function renderHomeSearch() {
  const input = $("home-search");
  const list = $("home-search-results");
  const ask = $("btn-ask-ai");
  if (!input || !list || !ask) return;
  const query = (input.value || "").trim();
  list.innerHTML = "";
  if (!query) {
    list.hidden = true;
    ask.hidden = true;
    return;
  }
  const qLang = uiLang === "en" ? "en" : detectLang(query);
  const rows = searchFaqs(query, qLang, SEARCH_LIST_MAX).filter((r) => rowScore(r) >= SEARCH_LIST_MIN_SCORE);
  const top = rows[0];
  const strong = top && isConfidentMatch(query, top, qLang);
  for (const row of rows) {
    const faq = row.faq;
    const details = document.createElement("details");
    details.className = "faq-search-hit";
    details.open = homeSearchExpanded.has(faq.id);
    const summary = document.createElement("summary");
    const preview = document.createElement("span");
    preview.className = "faq-search-preview";
    preview.textContent = answerPreview(faq, uiLang);
    summary.append(document.createTextNode(questionOf(faq, uiLang)), preview);
    const answer = document.createElement("div");
    answer.className = "faq-search-answer";
    answer.innerHTML = linkify(answerFor(faq, uiLang).text);
    details.append(summary, answer);
    details.addEventListener("toggle", () => {
      if (details.open) homeSearchExpanded.add(faq.id);
      else homeSearchExpanded.delete(faq.id);
    });
    list.appendChild(details);
  }
  list.hidden = rows.length === 0;
  ask.hidden = false;
  ask.dataset.mode = strong ? "optional" : "fallback";
}
function submitAskAiFromHome() {
  const text = ($("home-search") && $("home-search").value || "").trim();
  if (!text) return;
  ask(text);
}
function appendAiSources(card, item) {
  if (item.localClock) return;
  const box = document.createElement("div");
  box.className = "ai-sources";
  const title = document.createElement("div");
  title.className = "ai-sources-label";
  title.textContent = t("ai_sources_label");
  box.appendChild(title);
  const sources = item.sourceFaqs || [];
  if (!sources.length) {
    const p = document.createElement("p");
    p.className = "ai-sources-empty";
    p.textContent = t("ai_no_faq_source");
    box.appendChild(p);
  } else {
    const chips = document.createElement("div");
    chips.className = "chips";
    for (const faq of sources) {
      chips.appendChild(makeChip(questionOf(faq, uiLang), () => scrollToFaqEntry(faq.id)));
    }
    box.appendChild(chips);
  }
  card.appendChild(box);
}
`;

if (!html.includes("function faqTerms")) {
  html = html.replace("const THRESHOLD = 0.4;", `const THRESHOLD = 0.4;\n${jsInsert}`);
  html = html.replace(
    "const terms = lang === \"zh\" ? faq.terms_zh : faq.terms_ko;",
    "const terms = faqTerms(faq, lang);",
  );
  html = html.replace(
    /const terms = lang === "zh" \? faq\.terms_zh : faq\.terms_ko;/g,
    "const terms = faqTerms(faq, lang);",
  );
}

html = html.replace(
  /let uiLang = storageGet\("faq_ui_lang"\) === "ko" \? "ko" : "zh";/,
  `let uiLang = (() => {
    const saved = storageGet("faq_ui_lang");
    return saved === "ko" || saved === "en" ? saved : "zh";
  })();`,
);

html = html.replace(
  `function answerFor(faq, uiLang) {
  if (uiLang === "zh") {
    if ((faq.answer_zh || "").trim()) return {text: faq.answer_zh.trim(), fellBack: false};
    return {text: faq.answer, fellBack: true};
  }
  return {text: faq.answer, fellBack: false};
}`,
  `function answerFor(faq, uiLang) {
  if (uiLang === "zh" || uiLang === "en") {
    if ((faq.answer_zh || "").trim()) return {text: faq.answer_zh.trim(), fellBack: uiLang === "en"};
    return {text: faq.answer, fellBack: true};
  }
  return {text: faq.answer, fellBack: false};
}`,
);

html = html.replace(
  `function questionOf(faq, uiLang) {
  if (uiLang === "zh") {
    const z = (faq.question_zh || "").split("|").map(s => s.trim()).filter(Boolean);
    if (z[0]) return z[0];
  }
  const k = (faq.question_ko || "").split("|").map(s => s.trim()).filter(Boolean);
  return k[0] || faq.id;
}`,
  `function questionOf(faq, uiLang) {
  if (uiLang === "zh" || uiLang === "en") {
    const z = (faq.question_zh || "").split("|").map(s => s.trim()).filter(Boolean);
    if (z[0]) return z[0];
  }
  const k = (faq.question_ko || "").split("|").map(s => s.trim()).filter(Boolean);
  return k[0] || faq.id;
}`,
);

html = html.replace(
  `function setLang(lang, persist) {
    uiLang = lang === "ko" ? "ko" : "zh";
    if (persist) storageSet("faq_ui_lang", uiLang);
    document.documentElement.lang = uiLang === "ko" ? "ko" : "zh-CN";`,
  `function setLang(lang, persist) {
    uiLang = lang === "ko" ? "ko" : lang === "en" ? "en" : "zh";
    if (persist) storageSet("faq_ui_lang", uiLang);
    document.documentElement.lang = uiLang === "ko" ? "ko" : uiLang === "en" ? "en" : "zh-CN";`,
);

html = html.replace(
  `    $("btn-ko").setAttribute("aria-pressed", uiLang === "ko" ? "true" : "false");
    $("btn-zh").setAttribute("aria-pressed", uiLang === "zh" ? "true" : "false");`,
  `    $("btn-ko").setAttribute("aria-pressed", uiLang === "ko" ? "true" : "false");
    $("btn-zh").setAttribute("aria-pressed", uiLang === "zh" ? "true" : "false");
    if ($("btn-en")) $("btn-en").setAttribute("aria-pressed", uiLang === "en" ? "true" : "false");
    paintHomeSearchChrome();
    resetFaqCatalog();`,
);

html = html.replace(
  `  function requestAi(item, lang) {
    if (item.ai[lang]) return;
    item.ai[lang] = { state: "pending" };`,
  `  function requestAi(item, lang) {
    if (item.ai[lang]) return;
    item.sourceFaqs = faqContextRows(item.question, detectLang(item.question)).map((r) => r.faq);
    item.ai[lang] = { state: "pending" };`,
);

html = html.replace(
  `      body: JSON.stringify({
        question: String(item.question || "").slice(0, 300),
        lang,
        history: conversationHistory(item, lang),
      }),`,
  `      body: JSON.stringify({
        question: String(item.question || "").slice(0, 300),
        lang,
        history: conversationHistory(item, lang),
        faq_context: faqContextPayload(item.question, detectLang(item.question)),
      }),`,
);

html = html.replace(
  `  function otherAiLang(lang) {
    return lang === "ko" ? "zh" : "ko";
  }`,
  `  function otherAiLang(lang) {
    if (lang === "ko") return "zh";
    if (lang === "zh") return "ko";
    return "zh";
  }`,
);

if (!html.includes("appendAiSources(card, item)")) {
  html = html.replace(
    `          requestAnimationFrame(() => {
            if (overflowsClamp(body)) { more.hidden = false; syncClamp(); }
          });
        } else {
          const body = document.createElement("p");
          body.dataset.state = "ai-error";`,
    `          requestAnimationFrame(() => {
            if (overflowsClamp(body)) { more.hidden = false; syncClamp(); }
          });
          appendAiSources(card, item);
        } else {
          const body = document.createElement("p");
          body.dataset.state = "ai-error";`,
  );
}

html = html.replace(
  `  function t(key, vars) {
    let s = I18N[uiLang][key] || key;`,
  `  function t(key, vars) {
    let s = (I18N[uiLang] && I18N[uiLang][key]) || (I18N.zh && I18N.zh[key]) || key;`,
);

const initBlock = `
  $("btn-ask-ai").addEventListener("click", () => submitAskAiFromHome());
  $("home-search").addEventListener("input", () => renderHomeSearch());
  $("home-search").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const input = $("home-search");
      const query = (input.value || "").trim();
      if (!query) return;
      const rows = searchFaqs(query, uiLang === "en" ? "en" : detectLang(query), 1);
      const top = rows[0];
      if (top && isConfidentMatch(query, top, uiLang === "en" ? "en" : detectLang(query))) {
        homeSearchExpanded.add(top.faq.id);
        renderHomeSearch();
        return;
      }
      submitAskAiFromHome();
    }
  });
  $("btn-en").addEventListener("click", () => setLang("en", true));
  document.documentElement.dataset.searchReady = "1";
`;

if (!html.includes('dataset.searchReady')) {
  html = html.replace("  setLang(uiLang);\n  </script>", `${initBlock}  setLang(uiLang);\n  </script>`);
}

fs.writeFileSync(path, html);
console.log("Patched index.html");