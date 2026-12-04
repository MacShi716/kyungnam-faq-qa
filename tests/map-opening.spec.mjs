import { expect, test } from "@playwright/test";

const AI_HOST = /kyungnam-faq-zhipu-relay\.vercel\.app\/api\/ask/i;
const SCRIPT = /campus-map\.min\.js/;
const ZH_LOADING = "正在打开 3D 校园地图…";
const ZH_ERROR = "地图加载失败，请检查网络后重试。";

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function prepare(page) {
  await page.route(AI_HOST, (route) => route.abort("failed"));
}

async function expectMapOpened(page) {
  await expect(page.locator(".map-modal")).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".map-status")).toBeHidden({ timeout: 30000 });
}

async function expectButtonIdle(page, label) {
  await expect(page.locator("#btn-map")).toHaveText(label);
  await expect(page.locator("#btn-map")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#btn-map")).toBeEnabled();
}

test("shows loading while the lazy script is slow and clears it once the map shell appears", async ({ page }) => {
  test.setTimeout(90000);
  await prepare(page);
  let scriptRequests = 0;
  await page.route(SCRIPT, async (route) => {
    scriptRequests += 1;
    const response = await route.fetch();
    const body = await response.text();
    await delay(1200);
    await route.fulfill({ response, body });
  });

  await page.goto("/");
  await expect(page.locator("#btn-map")).toHaveText("地图");
  await expect(page.locator("#map-open-status")).toBeHidden();

  await page.locator("#btn-map").click();
  await expect(page.locator("#btn-map")).toHaveText(ZH_LOADING);
  await expect(page.locator("#btn-map")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("#btn-map")).toBeDisabled();
  await expect(page.locator("#map-open-status")).toBeVisible();
  await expect(page.locator("#map-open-status-text")).toHaveText(ZH_LOADING);
  await expect(page.locator("#map-open-retry")).toBeHidden();

  await expectMapOpened(page);
  await expect(page.locator("html")).toHaveClass(/map-lock/);
  await expectButtonIdle(page, "地图");
  await expect(page.locator("#map-open-status")).toBeHidden();

  await page.locator(".map-toolbar [data-map-action='close']").click();
  await expect(page.locator(".map-modal")).toHaveCount(0);
  await expect(page.locator("#map-open-status")).toBeHidden();
  await expectButtonIdle(page, "地图");
  expect(scriptRequests).toBe(1);
});

test("the map shell paints its loading line before the heavy scene build", async ({ page }) => {
  test.setTimeout(90000);
  await prepare(page);
  await page.addInitScript(() => {
    window.__mapFrames = [];
    const loop = () => {
      const modal = document.querySelector(".map-modal");
      const status = modal && modal.querySelector(".map-status");
      if (modal && status) {
        window.__mapFrames.push({
          loading: !status.hidden && status.textContent.trim().length > 0,
          built: status.hidden,
        });
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await page.goto("/");
  await page.locator("#btn-map").click();
  await expectMapOpened(page);
  const frames = await page.evaluate(() => window.__mapFrames);
  const firstBuilt = frames.findIndex((frame) => frame.built);
  expect(firstBuilt).toBeGreaterThan(0);
  expect(frames.slice(0, firstBuilt).some((frame) => frame.loading)).toBe(true);
});

test("clears homepage loading when the shell appears even if map data is still pending", async ({ page }) => {
  test.setTimeout(90000);
  await prepare(page);
  let releaseData;
  const dataGate = new Promise((resolve) => { releaseData = resolve; });
  await page.route(/osm-buildings\.json/, async (route) => {
    await dataGate;
    await route.continue();
  });

  await page.goto("/");
  await page.locator("#btn-map").click();
  await expect(page.locator(".map-modal")).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".map-status")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/map-lock/);
  await expectButtonIdle(page, "地图");
  await expect(page.locator("#map-open-status")).toBeHidden();

  await page.locator(".map-toolbar [data-map-action='close']").click();
  await expect(page.locator(".map-modal")).toHaveCount(0);
  releaseData();
  await page.waitForTimeout(300);
  await expect(page.locator("#map-open-status")).toBeHidden();
  await expect(page.locator("#btn-map")).toBeEnabled();
});

test("deduplicates simultaneous open attempts while the script is loading", async ({ page }) => {
  test.setTimeout(90000);
  await prepare(page);
  let scriptRequests = 0;
  await page.route(SCRIPT, async (route) => {
    scriptRequests += 1;
    const response = await route.fetch();
    const body = await response.text();
    const instrumented = `${body}\n;(() => {
      const original = window.CampusMap;
      window.__mapOpenCalls = 0;
      window.CampusMap = new Proxy(original, {
        get(target, name, receiver) {
          if (name !== "open") return Reflect.get(target, name, receiver);
          return function (...args) {
            window.__mapOpenCalls += 1;
            return Reflect.apply(target.open, target, args);
          };
        },
      });
    })();`;
    await delay(900);
    await route.fulfill({ status: response.status(), contentType: "application/javascript", body: instrumented });
  });

  await page.goto("/");
  await page.evaluate(() => {
    const button = document.getElementById("btn-map");
    const click = () => new MouseEvent("click", { bubbles: true, cancelable: true });
    button.dispatchEvent(click());
    button.dispatchEvent(click());
  });
  await expect(page.locator("#map-open-status")).toBeVisible();
  await expectMapOpened(page);
  await expect.poll(() => page.evaluate(() => window.__mapOpenCalls)).toBe(1);
  expect(scriptRequests).toBe(1);
});

test("shows a visible Chinese failure, restores the button, and retries successfully", async ({ page }) => {
  test.setTimeout(90000);
  await prepare(page);
  let scriptRequests = 0;
  await page.route(SCRIPT, async (route) => {
    scriptRequests += 1;
    if (scriptRequests === 1) return route.abort("failed");
    return route.continue();
  });

  await page.goto("/");
  await page.locator("#btn-map").click();
  await expect(page.locator("#map-open-status")).toBeVisible();
  await expect(page.locator("#map-open-status")).toHaveClass(/is-error/);
  await expect(page.locator("#map-open-status-text")).toHaveText(ZH_ERROR);
  await expect(page.locator("#map-open-retry")).toBeVisible();
  await expect(page.locator("#map-open-retry")).toHaveText("重试");
  await expectButtonIdle(page, "地图");
  await expect(page.locator(".map-modal")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveClass(/map-lock/);
  expect(await page.locator("script[src*='campus-map.min.js']").count()).toBe(0);

  await page.locator("#map-open-retry").click();
  await expectMapOpened(page);
  await expect(page.locator("#map-open-status")).toBeHidden();
  await expect(page.locator("#btn-map")).toBeEnabled();
  expect(scriptRequests).toBe(2);
});

test("shows Korean failure copy and retry, and follows a language switch", async ({ page }) => {
  test.setTimeout(60000);
  await prepare(page);
  await page.route(SCRIPT, (route) => route.abort("failed"));

  await page.goto("/");
  await page.locator("#btn-ko").evaluate((el) => el.click());
  await page.locator("#btn-map").click();
  await expect(page.locator("#map-open-status")).toBeVisible();
  await expect(page.locator("#map-open-status-text")).toHaveText("지도를 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.");
  await expect(page.locator("#map-open-retry")).toHaveText("다시 시도");
  await expectButtonIdle(page, "지도");
  await page.locator("#btn-zh").evaluate((el) => el.click());
  await expect(page.locator("#map-open-status-text")).toHaveText(ZH_ERROR);
  await expect(page.locator("#map-open-retry")).toHaveText("重试");
});

test("shows an error when the script loads without CampusMap", async ({ page }) => {
  test.setTimeout(90000);
  await prepare(page);
  let scriptRequests = 0;
  await page.route(SCRIPT, async (route) => {
    scriptRequests += 1;
    if (scriptRequests === 1) {
      return route.fulfill({ status: 200, contentType: "application/javascript", body: "/* no CampusMap */" });
    }
    return route.continue();
  });

  await page.goto("/");
  await page.locator("#btn-map").click();
  await expect(page.locator("#map-open-status-text")).toHaveText(ZH_ERROR);
  await expect(page.locator("#btn-map")).toBeEnabled();

  await page.locator("#map-open-retry").click();
  await expectMapOpened(page);
  expect(scriptRequests).toBe(2);
});

for (const variant of [
  { name: "a synchronous throw", open: "throw new Error('sync-open-failed');" },
  { name: "an asynchronous rejection", open: "return Promise.reject(new Error('async-open-failed'));" },
]) {
  test(`shows an error and restores the button on ${variant.name} from CampusMap.open`, async ({ page }) => {
    test.setTimeout(60000);
    await prepare(page);
    await page.addInitScript((open) => {
      window.CampusMap = { open: new Function(open) };
    }, variant.open);

    await page.goto("/");
    await page.locator("#btn-map").click();
    await expect(page.locator("#map-open-status")).toBeVisible();
    await expect(page.locator("#map-open-status-text")).toHaveText(ZH_ERROR);
    await expectButtonIdle(page, "地图");
  });
}
