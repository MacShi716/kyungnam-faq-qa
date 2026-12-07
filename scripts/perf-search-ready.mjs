import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const PORT = 4174;
const URL = `http://127.0.0.1:${PORT}/`;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function startServer() {
  return spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], {
    cwd: ROOT,
    stdio: "ignore",
  });
}

async function measure(viewport) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport });
  const t0 = Date.now();
  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#faq-search-input", { state: "visible" });
  const searchReadyMs = Date.now() - t0;
  await browser.close();
  return searchReadyMs;
}

const server = startServer();
await new Promise((r) => setTimeout(r, 400));
try {
  const desktop = await measure({ width: 1280, height: 800 });
  const mobile = await measure({ width: 390, height: 844 });
  console.log(JSON.stringify({ searchReadyMs: { desktop, mobile }, url: URL }, null, 2));
} finally {
  server.kill("SIGTERM");
}