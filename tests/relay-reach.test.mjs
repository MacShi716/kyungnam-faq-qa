// Relay reachability: when the AI relay does not answer the first connection within RELAY_PROBE_MS (e.g. *.vercel.app
// blocked in mainland China), AI is switched off for this visit via sessionStorage, without touching localStorage.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const RELAY_PROBE_MS");
const end = html.indexOf("\n}\n", html.indexOf("function resetRelay()")) + 3;
const snippet = html.slice(start, end);

function load({ fetchImpl, session = {} }) {
  const store = { ...session };
  const sessionStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function("fetch", "sessionStorage", "AbortController", "AI_ENDPOINT",
    `${snippet}\nreturn { relayReady, resetRelay, get state() { return relayState; }, RELAY_PROBE_MS };`)(fetchImpl, sessionStorage, AbortController, "https://relay.invalid/api/ask");
  return { api, store };
}

test("probe timeout is 3-5 s", () => {
  assert.ok(start > 0 && end > start);
  const { api } = load({ fetchImpl: () => Promise.resolve({ ok: true }) });
  assert.ok(api.RELAY_PROBE_MS >= 3000 && api.RELAY_PROBE_MS <= 5000);
});

test("reachable relay: ok, no session flag", async () => {
  const { api, store } = load({ fetchImpl: () => Promise.resolve({ ok: true }) });
  assert.equal(await api.relayReady(), true);
  assert.equal(api.state, "ok");
  assert.equal(store.faq_relay_down, undefined);
});

test("hanging relay: gives up after the probe timeout and remembers it for the session", async () => {
  let aborted = false;
  const fetchImpl = (u, o) => new Promise((_, rej) => o.signal.addEventListener("abort", () => { aborted = true; rej(new Error("abort")); }));
  const { api, store } = load({ fetchImpl });
  const t0 = Date.now();
  assert.equal(await api.relayReady(), false);
  const ms = Date.now() - t0;
  assert.ok(ms >= api.RELAY_PROBE_MS - 50 && ms < api.RELAY_PROBE_MS + 1000, `took ${ms}ms`);
  assert.ok(aborted);
  assert.equal(store.faq_relay_down, "1");
  let calls = 0;
  const again = load({ fetchImpl: () => { calls += 1; return Promise.resolve({}); }, session: store });
  assert.equal(await again.api.relayReady(), false, "a later page in the same visit skips the relay");
  assert.equal(calls, 0);
  again.api.resetRelay();
  assert.equal(await again.api.relayReady(), true, "retry re-probes");
  assert.equal(again.store.faq_relay_down, undefined);
});

test("network error marks the relay down immediately", async () => {
  const { api } = load({ fetchImpl: () => Promise.reject(new TypeError("Failed to fetch")) });
  assert.equal(await api.relayReady(), false);
});

test("AI and translation requests wait for the probe; failure shows the unavailable notice", () => {
  assert.match(html, /relayReady\(\)\.then\(\(ok\) => \{\s*if \(!ok\) \{ finish\(null, "relay_down"\)/);
  assert.match(html, /relayReady\(\)\.then\(\(ok\) => \(ok \? translateViaRelay/);
  assert.match(html, /t\(relayDown \? "ai_unavail" : "ai_error"\)/);
  assert.match(html, /"ai_unavail": "AI 暂时不可用/);
  assert.doesNotMatch(snippet, /localStorage/);
});
