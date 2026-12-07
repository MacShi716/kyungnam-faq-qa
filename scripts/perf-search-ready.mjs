#!/usr/bin/env node
import { spawn } from "node:child_process";
import { chromium, devices } from "@playwright/test";

const PORT = 4174;
const base = `http://127.0.0.1:${PORT}/`;

function serve() {
  return spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], {
    cwd: new URL("..", import.meta.url).pathname,
    stdio: "ignore",
  });
}

async function measure(label, viewport) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ ...viewport, reducedMotion: "reduce" });
  const page = await context.newPage();
  const t0 = Date.now();
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.searchReady === "1");
  const searchReadyMs = Date.now() - t0;
  const paint = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    return {
      fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
      domContentLoaded: nav?.domContentLoadedEventEnd ?? null,
    };
  });
  await browser.close();
  return { label, searchReadyMs, ...paint };
}

const server = serve();
await new Promise((r) => setTimeout(r, 400));
const results = [
  await measure("desktop", { viewport: { width: 1280, height: 800 } }),
  await measure("phone", { ...devices["iPhone 13"], viewport: devices["iPhone 13"].viewport }),
];
server.kill();
console.log(JSON.stringify({ url: base, results }, null, 2));