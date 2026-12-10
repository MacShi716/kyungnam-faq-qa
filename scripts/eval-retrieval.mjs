// Retrieval eval: node scripts/eval-retrieval.mjs [--data=retrieval-eval.json|retrieval-eval-final.json] [--split=dev|test|final|all] [--html=index.html] [--verbose] [--json]
import fs from "node:fs";

const arg = (name, dflt) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : dflt; };
const htmlPath = arg("html", new URL("../index.html", import.meta.url).pathname);
const splitArg = arg("split", "all");
const verbose = process.argv.includes("--verbose");
const asJson = process.argv.includes("--json");
const dataPath = new URL(`../tests/data/${arg("data", "retrieval-eval.json")}`, import.meta.url);

const html = fs.readFileSync(htmlPath, "utf8");
const start = html.indexOf("const FAQ_DATA");
const end = html.indexOf("\n  let uiLang");
const api = new Function(`let uiLang = "zh";${html.slice(start, end)}
  return { setUi(v) { uiLang = v; }, searchFaqs, acceptedFaq, detectLang, isOutOfScope: typeof isOutOfScope === "function" ? isOutOfScope : () => false };
`)();

const items = JSON.parse(fs.readFileSync(dataPath, "utf8")).items.filter((i) => splitArg === "all" || i.split === splitArg);
const rows = [];
const t0 = performance.now();
for (const it of items) {
  api.setUi(it.lang === "ko" ? "ko" : it.lang === "en" ? "en" : "zh");
  const lang = api.detectLang(it.q);
  const ranked = api.searchFaqs(it.q, lang, 5).map((r) => r.faq.id);
  const acc = api.acceptedFaq(it.q, lang);
  rows.push({ ...it, ranked, accepted: acc ? acc.id : null, scoped: api.isOutOfScope(it.q) });
}
const ms = performance.now() - t0;

function stat(list) {
  const pos = list.filter((r) => r.expect !== "none");
  const neg = list.filter((r) => r.expect === "none");
  const abstain = list.filter((r) => r.accepted === null);
  const tp = abstain.filter((r) => r.expect === "none").length;
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  return {
    n: list.length, inScope: pos.length, none: neg.length,
    top1: pct(pos.filter((r) => r.ranked[0] === r.expect).length, pos.length),
    top3: pct(pos.filter((r) => r.ranked.slice(0, 3).includes(r.expect)).length, pos.length),
    direct: pct(pos.filter((r) => r.accepted === r.expect).length, pos.length),
    wrongConfident: pct(pos.filter((r) => r.accepted && r.accepted !== r.expect).length, pos.length),
    noneRecall: pct(tp, neg.length),
    nonePrecision: pct(tp, abstain.length),
    falseConfidentOnNone: pct(neg.filter((r) => r.accepted !== null).length, neg.length),
  };
}
const out = { split: splitArg, perQueryMs: Math.round((ms / items.length) * 100) / 100, all: stat(rows) };
for (const lang of ["zh", "ko", "en", "mixed"]) out[lang] = stat(rows.filter((r) => r.lang === lang));
if (asJson) console.log(JSON.stringify(out, null, 1));
else {
  console.log(`split=${splitArg} items=${items.length} ${out.perQueryMs} ms/query`);
  console.log("lang   n   inScope top1  top3  direct wrongConf | none noneRecall nonePrec falseConfNone");
  for (const k of ["zh", "ko", "en", "mixed", "all"]) {
    const s = out[k];
    console.log(`${k.padEnd(6)} ${String(s.n).padStart(3)} ${String(s.inScope).padStart(7)} ${String(s.top1).padStart(5)} ${String(s.top3).padStart(5)} ${String(s.direct).padStart(6)} ${String(s.wrongConfident).padStart(9)} | ${String(s.none).padStart(4)} ${String(s.noneRecall).padStart(10)} ${String(s.nonePrecision).padStart(8)} ${String(s.falseConfidentOnNone).padStart(13)}`);
  }
}
if (verbose) {
  for (const r of rows) {
    const bad = r.expect === "none" ? r.accepted !== null : r.ranked[0] !== r.expect;
    if (bad) console.log(`MISS ${r.lang} want=${r.expect} top=${r.ranked.slice(0, 3).join(",")} accepted=${r.accepted} | ${r.q}`);
  }
}
