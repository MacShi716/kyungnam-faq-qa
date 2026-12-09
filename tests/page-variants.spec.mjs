import { expect, test } from "@playwright/test";

const AI_HOST = /kyungnam-faq-zhipu-relay\.vercel\.app\/api\/ask/i;

async function installAi(page, { delayMs = 0, status = 200 } = {}) {
  const posts = [];
  await page.route(AI_HOST, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
      return;
    }
    posts.push(req.postData() || "");
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({
      status,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify(status === 200 ? { answer: "Mock AI answer." } : { error: "boom" }),
    });
  });
  return posts;
}

test.describe("English UI answers from the FAQ without waiting for the AI", () => {
  test("example chips and typed English questions hit local FAQ entries", async ({ page }) => {
    const posts = await installAi(page);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto("/");
    await page.locator("#btn-en").click();
    await page.locator(".examples button").nth(2).click();
    await expect(page.locator("#thread .card").last()).toContainText("延长滞留期间");
    await page.locator("#input").fill("how do I take a leave of absence");
    await page.keyboard.press("Enter");
    await expect(page.locator("#thread .card").last()).toContainText("休学");
    await page.locator("#input").fill("where is the design hall");
    await page.keyboard.press("Enter");
    await expect(page.locator("#thread .card").last()).toContainText("设计馆");
    expect(posts.length).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe("Quick picks while the AI is slow or failing", () => {
  test("pending AI shows tap-to-answer FAQ chips that answer instantly", async ({ page }) => {
    const posts = await installAi(page, { delayMs: 4000 });
    await page.goto("/");
    await page.locator("#btn-zh").click();
    await page.locator("#input").fill("食堂多少钱一顿");
    await page.keyboard.press("Enter");
    const card = page.locator("#thread .card").last();
    await expect(card.locator(".ai-loading")).toBeVisible();
    const pick = card.locator(".picks button").first();
    await expect(pick).toBeVisible();
    await pick.click();
    await expect(page.locator("#thread .card").last()).toContainText("汉马馆");
    expect(posts.length).toBe(1);
  });

  test("failed AI still offers FAQ chips and a retry", async ({ page }) => {
    await installAi(page, { status: 500 });
    await page.goto("/");
    await page.locator("#btn-zh").click();
    await page.locator("#input").fill("食堂多少钱一顿");
    await page.keyboard.press("Enter");
    const card = page.locator("#thread .card").last();
    await expect(card.locator("[data-state='ai-error']")).toBeVisible();
    await expect(card.locator(".picks button").first()).toBeVisible();
  });
});

test.describe("Phone header", () => {
  test("clear and map buttons share one row and the page does not scroll sideways", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/");
    const clear = await page.locator("#btn-clear").boundingBox();
    const map = await page.locator("#btn-map").boundingBox();
    const lang = await page.locator(".lang").boundingBox();
    expect(Math.abs(clear.y - map.y)).toBeLessThan(2);
    expect(clear.y).toBeGreaterThan(lang.y + lang.height - 1);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
