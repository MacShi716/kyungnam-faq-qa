// Dev-only helper: lists top1-correct-but-not-instant, wrong-instant and top1 misses for a tuning set.
import fs from "node:fs";
const data = process.argv[2] || "retrieval-dev2.json";
const split = process.argv[3] || "";
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const api = new Function(`let uiLang = "zh";${html.slice(html.indexOf("const FAQ_DATA"), html.indexOf("\n  let uiLang"))}
  return { setUi(v) { uiLang = v; }, searchFaqs, acceptedFaq, detectLang };`)();
const items = JSON.parse(fs.readFileSync(new URL(`../tests/data/${data}`, import.meta.url), "utf8")).items.filter((i) => !split || i.split === split);
if (/final/.test(data) || split === "test") { console.error("refusing to list held-out misses"); process.exit(1); }
for (const it of items) {
  api.setUi(it.lang === "ko" ? "ko" : it.lang === "en" ? "en" : "zh");
  const l = api.detectLang(it.q);
  const r = api.searchFaqs(it.q, l, 3).map((x) => x.faq.id);
  const a = (api.acceptedFaq(it.q, l) || {}).id || null;
  let tag = "";
  if (it.expect === "none") { if (a) tag = "FALSE-INSTANT"; }
  else if (a && a !== it.expect) tag = "WRONG-INSTANT";
  else if (r[0] !== it.expect) tag = "MISS";
  else if (!a) tag = "NOT-INSTANT";
  if (tag) console.log(`${tag.padEnd(13)} ${it.lang} want=${it.expect} top=${r.join(",")} acc=${a} | ${it.q}`);
}
