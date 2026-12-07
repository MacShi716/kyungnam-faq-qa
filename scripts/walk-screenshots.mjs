/** Walk-mode screenshots (HUD, route, minimap, avatar) with detail panel closed. */
import { chromium } from "playwright";
import fs from "node:fs";

const url = process.argv[2] || "http://127.0.0.1:4173/";
const outDir = "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

async function shot(page, name) {
  await page.screenshot({ path: `${outDir}/${name}`, fullPage: false });
  console.log("wrote", `${outDir}/${name}`);
}

async function pickDestination(page) {
  await page.locator(".map-toolbar [data-map-action='directory']").click();
  await page.locator(".map-search").fill("국제처");
  await page.locator(".map-list button[data-faq-id='F86']").click();
  await page.waitForTimeout(700);
}

async function walkDesktop(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator("#btn-map").click();
  await page.waitForSelector(".map-status", { state: "hidden", timeout: 60000 });
  await pickDestination(page);
  await page.locator(".map-toolbar [data-map-action='walk']").click();
  await page.waitForFunction(() => {
    const nav = window.CampusMap?.debugNavState?.();
    return nav && nav.active && nav.points > 1 && nav.hudVisible;
  }, null, { timeout: 15000 });
  await page.locator(".map-detail-close").click({ force: true });
  await expectHud(page);
  await page.waitForTimeout(500);
  await shot(page, "walk-nav-desktop.png");
  await page.close();
}

async function expectHud(page) {
  await page.waitForFunction(() => {
    const root = document.querySelector(".map-modal");
    return root && !root.classList.contains("info-open");
  }, null, { timeout: 5000 });
  await page.waitForSelector(".map-nav-hud:not([hidden])", { timeout: 5000 });
  await page.waitForSelector(".map-minimap:not([hidden])", { timeout: 5000 });
}

async function walkPhone(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator("#btn-map").click();
  await page.waitForSelector(".map-status", { state: "hidden", timeout: 60000 });
  await pickDestination(page);
  await page.locator(".map-toolbar [data-map-action='walk']").click();
  await page.waitForFunction(() => {
    const nav = window.CampusMap?.debugNavState?.();
    return nav && nav.active && nav.points > 1;
  }, null, { timeout: 15000 });
  await page.evaluate(() => {
    document.querySelector(".map-detail-close")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await expectHud(page);
  await page.evaluate(() => window.CampusMap.debugPeekRouteAhead());
  await page.waitForTimeout(600);
  await shot(page, "walk-nav-phone.png");
  await page.close();
}

async function avatarFront(browser) {
  const page = await browser.newPage({ viewport: { width: 720, height: 900 } });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator("#btn-map").click();
  await page.waitForSelector(".map-status", { state: "hidden", timeout: 60000 });
  await pickDestination(page);
  await page.locator(".map-toolbar [data-map-action='walk']").click();
  await page.waitForFunction(() => window.CampusMap?.debugWalkState?.()?.active, null, { timeout: 15000 });
  await page.evaluate(() => window.CampusMap.debugAvatarFrontView());
  await page.waitForTimeout(250);
  await shot(page, "avatar-front.png");
  await page.close();
}

async function routeOverview(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator("#btn-map").click();
  await page.waitForSelector(".map-status", { state: "hidden", timeout: 60000 });
  await pickDestination(page);
  await page.locator(".map-toolbar [data-map-action='walk']").click();
  await page.waitForFunction(() => {
    const nav = window.CampusMap?.debugNavState?.();
    return nav && nav.active && nav.points > 1;
  }, null, { timeout: 15000 });
  await page.locator(".map-detail-close").click({ force: true });
  await page.waitForFunction(() => {
    const root = document.querySelector(".map-modal");
    return root && !root.classList.contains("info-open");
  }, null, { timeout: 5000 });
  await page.evaluate(() => {
    document.querySelector(".map-modal")?.classList.add("dir-collapsed");
    window.CampusMap.debugRouteOverviewShot();
  });
  await page.waitForTimeout(450);
  await shot(page, "walk-route-overview.png");
  await page.close();
}

const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  await walkDesktop(browser);
  await walkPhone(browser);
  await avatarFront(browser);
  await routeOverview(browser);
} finally {
  await browser.close();
}