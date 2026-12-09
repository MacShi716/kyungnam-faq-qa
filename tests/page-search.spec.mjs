import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const AI_HOST = /kyungnam-faq-zhipu-relay\.vercel\.app\/api\/ask/i;
const ARTIFACTS = "/opt/cursor/artifacts";

async function installAi(page) {
  const posts = [];
  await page.route(AI_HOST, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
      return;
    }
    const body = req.postData() || "";
    posts.push(body);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "content-type": "application/json" },
      body: JSON.stringify({ answer: "Mock AI answer for tests." }),
    });
  });
  return posts;
}

test.describe("FAQ hero search", () => {
  test("zh/ko/en local matches appear in hero search", async ({ page }) => {
    await page.goto("/");
    const input = page.locator("#faq-search-input");
    await expect(input).toBeVisible();

    await page.locator("#btn-zh").click();
    await input.fill("休学");
    await expect(page.locator("#faq-search-results")).toBeVisible();
    await expect(page.locator("#faq-search-results")).toContainText("休学");

    await page.locator("#btn-ko").click();
    await input.fill("휴학");
    await expect(page.locator("#faq-search-results")).toContainText("휴학");

    await page.locator("#btn-en").click();
    await input.fill("completely unknown parking permit policy xyz");
    await expect(page.locator("#faq-search-ask")).toBeVisible();
  });

  test("no confident match can ask AI (mocked) and shows sources", async ({ page, browserName }) => {
    const posts = await installAi(page);
    await page.goto("/");
    await page.locator("#btn-zh").click();
    const input = page.locator("#faq-search-input");
    await input.fill("完全没有的乱七八糟问题xyz");
    await page.locator("#faq-search-ask").click();
    await expect(page.locator("#thread .card").last()).toContainText("Mock AI answer");
    expect(posts.length).toBeGreaterThan(0);
    const payload = JSON.parse(posts[0]);
    expect(Array.isArray(payload.context)).toBe(true);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: path.join(ARTIFACTS, `faq-search-ai-desktop-${browserName}.png`), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(ARTIFACTS, `faq-search-ai-mobile-${browserName}.png`), fullPage: true });
  });

  test("date question stays local without relay", async ({ page }) => {
    const posts = [];
    await page.route(AI_HOST, async (route) => {
      posts.push(1);
      await route.abort("failed");
    });
    await page.goto("/");
    await page.locator("#btn-zh").click();
    await page.locator("#faq-search-input").fill("今天是星期几");
    await page.locator("#faq-search-input").press("Enter");
    const card = page.locator("#thread .card").last();
    await expect(card).not.toContainText("Mock");
    await expect(card.locator(".badge.clock")).toHaveText("首尔时间 · 按本机时钟");
    await expect(card.locator(".badge.ai")).toHaveCount(0);
    await expect(card.locator(".ai-sources")).toHaveCount(0);
    await expect(card).not.toContainText("官方 FAQ 中未找到相关条目");
    expect(posts.length).toBe(0);
  });

  test("search results screenshot desktop and mobile", async ({ page, browserName }) => {
    await page.goto("/");
    await page.locator("#btn-ko").click();
    await page.locator("#faq-search-input").fill("수강신청");
    await expect(page.locator("#faq-search-results")).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: path.join(ARTIFACTS, `faq-search-hits-desktop-${browserName}.png`), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(ARTIFACTS, `faq-search-hits-mobile-${browserName}.png`), fullPage: true });
  });
});

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
});