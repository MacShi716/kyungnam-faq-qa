import { expect, test } from "@playwright/test";

const AI_HOST = "**/kyungnam-faq-zhipu-relay.vercel.app/**";

function cors() {
  return { "access-control-allow-origin": "*" };
}

async function mockAi(page, answer = "模拟 AI 回答") {
  await page.route(AI_HOST, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: cors(),
      body: JSON.stringify({ answer }),
    });
  });
}

test("home search shows FAQ matches in zh, ko, and en", async ({ page }) => {
  await page.goto("/");
  const input = page.locator("#home-search");

  await input.fill("休学");
  await expect(page.locator(".faq-search-hit").first()).toContainText("休学");
  await expect(page.locator("#btn-ask-ai")).toBeVisible();

  await page.locator("#btn-ko").click();
  await input.fill("휴학");
  await expect(page.locator(".faq-search-hit").first()).toContainText("휴학");

  await page.locator("#btn-en").click();
  await input.fill("dorm");
  await expect(page.locator(".faq-search-hit").first()).toBeVisible();
});

test("no FAQ match uses AI and shows source links when context exists", async ({ page }) => {
  let seenBody = null;
  await page.route(AI_HOST, async (route) => {
    const body = route.request().postDataJSON();
    seenBody = body;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: cors(),
      body: JSON.stringify({ answer: "宿舍一般通过学生信息系统申请。" }),
    });
  });
  await page.goto("/");
  await page.locator("#home-search").fill("完全无关的xyz问题abc");
  await page.locator("#btn-ask-ai").click();
  await expect(page.locator(".card").filter({ hasText: "宿舍一般通过" })).toBeVisible();
  expect(Array.isArray(seenBody?.faq_context)).toBe(true);
  await expect(page.locator(".ai-sources")).toBeVisible();
});

test("AI answer without FAQ context shows plain disclaimer", async ({ page }) => {
  let contextLen = -1;
  await page.route(AI_HOST, async (route) => {
    contextLen = route.request().postDataJSON()?.faq_context?.length ?? 0;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: cors(),
      body: JSON.stringify({ answer: "Just a guess." }),
    });
  });
  await page.goto("/");
  await page.locator("#home-search").fill("你好");
  await page.locator("#btn-ask-ai").click();
  await expect(page.locator(".badge.ai")).toBeVisible();
  expect(contextLen).toBe(0);
  await expect(page.locator(".ai-sources-empty")).toContainText(/官方 FAQ/);
});

test("artifact screenshots: search hits and AI sources", async ({ page }) => {
  await mockAi(page, "请向国际处确认具体流程。");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.locator("#home-search").fill("签证");
  await page.screenshot({ path: "/opt/cursor/artifacts/search-desktop-zh.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#home-search").fill("비자");
  await page.locator("#btn-ko").click();
  await page.screenshot({ path: "/opt/cursor/artifacts/search-phone-ko.png", fullPage: true });
  await page.locator("#home-search").fill("noop-artifact-query-xyz");
  await page.locator("#btn-ask-ai").click();
  await expect(page.locator(".ai-sources")).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/ai-sources-phone.png", fullPage: true });
});

test("date question from home search path still answers locally", async ({ page }) => {
  let calls = 0;
  await page.route(AI_HOST, async (route) => {
    calls += 1;
    await route.fulfill({ status: 500, body: "{}" });
  });
  await page.clock.install({ time: new Date("2026-12-06T06:30:00.000Z") });
  await page.goto("/");
  await page.locator("#home-search").fill("今天是星期几");
  await page.locator("#btn-ask-ai").click();
  await expect(page.locator(".card").filter({ hasText: "星期日" })).toBeVisible();
  expect(calls).toBe(0);
});