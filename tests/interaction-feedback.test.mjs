// Interaction feedback pass: breathing busy state, toasts, chip press, smooth scroll, reduced motion.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const map = fs.readFileSync(new URL("../map-src/campus-map.js", import.meta.url), "utf8");
const bundle = fs.readFileSync(new URL("../assets/map/campus-map.min.js", import.meta.url), "utf8");
const pick = (re) => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };

test("toast: one polite live region, empty at load, three languages for all four kinds", () => {
  assert.match(html, /<div id="toast" class="toast" role="status" aria-live="polite" aria-atomic="true"><\/div>/);
  const block = pick(/const TOAST_TEXT = \{[\s\S]*?\n  \};/);
  for (const lang of ["zh", "ko", "en"]) {
    const row = block.slice(block.indexOf("    " + lang + ":"));
    for (const k of ["copied", "lang", "dark", "light", "locate"]) assert.match(row.split("\n")[0], new RegExp(k + ":"), lang + " " + k);
  }
  assert.match(block, /已复制回答/); assert.match(block, /답변을 복사했습니다/); assert.match(block, /Answer copied/);
  assert.match(block, /已切换为中文/); assert.match(block, /한국어로 전환했습니다/); assert.match(block, /Switched to English/);
  assert.match(block, /已切换深色模式/); assert.match(block, /已切换浅色模式/);
  assert.match(block, /已定位到 \{name\}/); assert.match(block, /\{name\} 위치로 이동했습니다/); assert.match(block, /Located \{name\}/);
});

test("toast is only fired from user actions: copy, setLang(persist), paintTheme(persist), map locate", () => {
  assert.match(html, /showToast\("copied"\)/);
  assert.match(html, /if \(persist && uiLang !== prevLang\) showToast\("lang"\)/);
  assert.match(html, /if \(persist && themeChanged\) showToast\(mode === "dark" \? "dark" : "light"\)/);
  assert.match(html, /onLocate\(names\) \{ if \(names\) showToast\("locate"/);
  assert.equal((html.match(/showToast\(/g) || []).length, 5, "definition + 4 triggers only");
  assert.match(html, /setLang\(uiLang\);\n/, "initial setLang has no persist flag");
});

test("toast replaces in place: single element, timers cleared, text cleared after hide", () => {
  const fn = pick(/function showToast\(kind, name\) \{[\s\S]*?\n  \}\n  function aiBreath/);
  assert.match(fn, /clearTimeout\(toastTimer\)/);
  assert.match(fn, /clearTimeout\(toastClearTimer\)/);
  assert.match(fn, /el\.textContent = ""/);
  assert.doesNotMatch(fn, /createElement|appendChild/);
});

test("toast colours meet WCAG AA in both themes", () => {
  const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const light = pick(/\.toast \{[\s\S]*?\}/);
  const dark = pick(/html\[data-theme="dark"\] \.toast \{[^}]*\}/);
  const [lbg, lfg] = [light.match(/background: (#[0-9A-F]{6})/)[1], light.match(/ color: (#[0-9A-F]{6})/)[1]];
  const [dbg, dfg] = [dark.match(/background: (#[0-9A-F]{6})/)[1], dark.match(/ color: (#[0-9A-F]{6})/)[1]];
  assert.ok(ratio(lbg, lfg) >= 4.5, "light " + ratio(lbg, lfg));
  assert.ok(ratio(dbg, dfg) >= 4.5, "dark " + ratio(dbg, dfg));
  assert.match(light, /pointer-events: none/);
});

test("breathing indicator: ring on loading and streaming cards, busy send button, none left after the answer", () => {
  assert.match(html, /card\.append\(badge, live, aiBreath\(\)\)/);
  assert.match(html, /appendPicks\(card, item\);\n          card\.appendChild\(aiBreath\(\)\)/);
  assert.match(html, /@keyframes aiBreathe/);
  assert.match(html, /\.composer button\.send\.busy \{ animation: sendBreathe/);
  assert.match(html, /const SEND_COOLDOWN_MS = 900/);
  assert.match(html, /send_busy": "回复中…"/);
});

test("chips: press and hover feedback, hover only on fine pointers", () => {
  assert.match(html, /@media \(hover: hover\) and \(pointer: fine\) \{\n  \.examples button:hover, \.chips button:hover, \.guess-item:hover \{ transform: translateY\(-1px\); \}/);
  assert.match(html, /\.examples button:active, \.chips button:active, \.guess-item:active[^{]*\{ transform: scale\(0\.97\); \}/);
});

test("smooth scroll goes through motionBehavior(); streaming token scrolls stay instant", () => {
  assert.match(html, /function motionBehavior\(\) \{ return window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches \? "auto" : "smooth"; \}/);
  assert.match(html, /function scrollToEnd\(smooth\)/);
  assert.match(html, /window\.scrollTo\(\{ top: scroller\.scrollHeight, behavior: motionBehavior\(\) \}\)/);
  assert.equal((html.match(/scrollToEnd\(true\)/g) || []).length, 4);
  assert.match(html, /rec\.streamEl\.textContent = text; scrollToEnd\(\); return;/);
  assert.match(html, /block: "center", behavior: motionBehavior\(\)/);
  assert.doesNotMatch(html, /behavior: reduceMotion/);
});

test("prefers-reduced-motion: breathing, press and toast transitions are switched off", () => {
  const blocks = html.match(/@media \(prefers-reduced-motion: reduce\) \{\n  \.ai-breath[\s\S]*?\n\}\n/);
  assert.ok(blocks);
  const b = blocks[0];
  assert.match(b, /\.ai-breath \{ animation: none !important/);
  assert.match(b, /\.composer button\.send\.busy \{ animation: none !important/);
  assert.match(b, /\.toast, \.toast\.show \{ transition: none !important; transform: translate\(-50%, 0\) !important/);
  assert.match(b, /transform: none !important/);
});

test("map: locate callback is wired, bundle rebuilt, English map and KST fixes kept", () => {
  assert.match(map, /onLocate: opts\.onLocate/);
  assert.match(map, /if \(opts\.onLocate\) session\.onLocate = opts\.onLocate/);
  assert.match(map, /notifyLocate\(shell, record\.entries\.length \? focus : null, record\.building\)/);
  assert.match(map, /behavior: motionBehavior\(\)/);
  assert.match(bundle, /onLocate/);
  assert.match(bundle, /prefers-reduced-motion: reduce/);
  assert.match(map, /UTC\+8|Seoul|KST|서울/i);
  for (const id of ["1061922824", "1062066160", "1035936806"]) assert.ok(!new RegExp("notifyLocate[^\\n]*" + id).test(map));
});
