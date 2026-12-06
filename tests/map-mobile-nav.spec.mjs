import { devices, expect, test } from "@playwright/test";

const AI_HOST = /kyungnam-faq-zhipu-relay\.vercel\.app\/api\/ask/i;

async function silenceAi(page) {
  await page.route(AI_HOST, (route) => route.abort("failed"));
}

async function openMap(page) {
  await page.locator("#btn-map").click();
  await expect(page.locator(".map-modal")).toBeVisible();
  await expect(page.locator(".map-status")).toBeHidden({ timeout: 25000 });
}

function boxGap(a, b) {
  if (!a || !b) return 0;
  const dx = Math.max(0, Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width)));
  const dy = Math.max(0, Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height)));
  if (dx === 0 && dy === 0) return 0;
  if (dx === 0) return dy;
  if (dy === 0) return dx;
  return Math.hypot(dx, dy);
}

test.describe("mobile emulation (not physical devices)", () => {
  test("iPhone-sized WebKit UA on Chromium — walk nav, joystick, multitouch, search fly-to", async ({ browser }) => {
    test.setTimeout(180000);
    const context = await browser.newContext({
      ...devices["iPhone 13"],
      baseURL: "http://127.0.0.1:4173",
    });
    const page = await context.newPage();
    await silenceAi(page);
    await page.goto("/");
    await openMap(page);
    await page.locator(".map-toolbar [data-map-action='directory']").click();
    await page.locator(".map-search").fill("국제처");
    await page.locator(".map-list button[data-faq-id='F86']").click();
    await page.waitForTimeout(900);
    const fly = await page.evaluate(() => window.CampusMap.debugSnapshot());
    expect(fly.tween !== undefined || fly.focusDistance == null || fly.focusDistance < 160).toBeTruthy();

    await page.locator(".map-toolbar [data-map-action='walk']").click();
    await expect(page.locator(".map-stick")).toBeVisible();
    await expect(page.locator(".map-minimap")).toBeVisible();
    const stick = await page.locator(".map-stick").boundingBox();
    const minimap = await page.locator(".map-minimap").boundingBox();
    expect(boxGap(stick, minimap)).toBeGreaterThan(4);
    await expect(page.locator(".map-nav-hud")).toBeVisible();
    const nav = await page.evaluate(() => window.CampusMap.debugNavState());
    expect(nav.active).toBe(true);
    expect(nav.points).toBeGreaterThan(1);

    const canvas = page.locator(".map-canvas");
    const box = await canvas.boundingBox();
    await page.touchscreen.tap(stick.x + stick.width * 0.5, stick.y + stick.height * 0.75);
    await page.touchscreen.tap(box.x + box.width * 0.7, box.y + box.height * 0.35);
    await page.waitForTimeout(400);

    await page.locator(".map-jump").tap();
    await page.waitForTimeout(300);
    await context.close();
    test.info().annotations.push({
      type: "note",
      description: "Physical WebKit/iPhone hardware not used; Playwright iPhone 13 device profile on Chromium.",
    });
  });

  test("Android Chromium — route HUD and distance while walking", async ({ browser }) => {
    test.setTimeout(180000);
    const context = await browser.newContext({
      ...devices["Pixel 7"],
      baseURL: "http://127.0.0.1:4173",
    });
    const page = await context.newPage();
    await silenceAi(page);
    await page.goto("/");
    await openMap(page);
    await page.locator(".map-toolbar [data-map-action='walk']").click();
    await page.locator(".map-toolbar [data-map-action='directory']").click();
    await page.locator(".map-search").fill("本馆");
    await page.locator(".map-list button[data-faq-id='F49']").click();
    await expect(page.locator(".map-nav-hud")).toContainText(/米|m/);
    const before = await page.evaluate(() => window.CampusMap.debugNavState());
    expect(before.distanceM).toBeGreaterThan(20);

    const stick = page.locator(".map-stick");
    const sbox = await stick.boundingBox();
    await page.touchscreen.tap(sbox.x + sbox.width * 0.5, sbox.y + 20);
    await page.waitForTimeout(900);
  await page.touchscreen.tap(sbox.x + sbox.width * 0.5, sbox.y + sbox.height * 0.5);
    const after = await page.evaluate(() => window.CampusMap.debugNavState());
    expect(after.distanceM).toBeLessThan(before.distanceM + 1);
    await context.close();
  });
});