import { expect, test } from "@playwright/test";

import { addWidget, expandWidgetSettings } from "./helpers";

const hitokoto = "https://v1.hitokoto.cn/**";

test.beforeEach(async ({ page }) => {
  await page.route("https://api.unsplash.com/**", (route) =>
    route.fulfill({ json: [] }),
  );
});

test("switching to Hitokoto cancels the previous provider", async ({
  page,
}) => {
  const quotable = "**/quotes/random?limit=1";
  await page.route(quotable, () => {});
  await page.route(hitokoto, (route) =>
    route.fulfill({ json: { hitokoto: "New quote" } }),
  );
  await page.goto("/");
  const pending = page.waitForRequest(quotable);
  await addWidget(page, "widget/quote");
  const previous = await pending;
  const cancelled = page.waitForEvent(
    "requestfailed",
    (request) => request === previous,
  );
  await expandWidgetSettings(page, "Quotes");
  await page.getByLabel("Hitokoto (Chinese quotes)").check();
  await cancelled;
  await expect(page.locator(".Quote")).toContainText("New quote");
});

test("combines rapid Hitokoto category changes into one request", async ({
  page,
}) => {
  await page.clock.install();
  await page.route("**/quotes/random?limit=1", (route) =>
    route.fulfill({ json: [{ content: "Quotable result" }] }),
  );
  await page.goto("/");
  await addWidget(page, "widget/quote");
  await expandWidgetSettings(page, "Quotes");
  await expect(page.locator(".Quote")).toContainText("Quotable result");
  const requests: string[] = [];
  await page.route(hitokoto, (route) => {
    requests.push(route.request().url());
    if (requests.length === 1) return;
    return route.fulfill({ json: { hitokoto: "Filtered quote" } });
  });
  const pending = page.waitForRequest(hitokoto);
  await page.getByLabel("Hitokoto (Chinese quotes)").check();
  const first = await pending;
  const cancelled = page.waitForEvent(
    "requestfailed",
    (request) => request === first,
  );
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.getByLabel("Literature", { exact: true }).check();
  await cancelled;
  await page.clock.runFor(250);
  await page.getByLabel("Poetry").check();
  await page.clock.runFor(499);
  expect(requests).toHaveLength(1);
  await page.clock.resume();
  await expect(page.locator(".Quote")).toContainText("Filtered quote");
  expect(requests).toEqual([
    "https://v1.hitokoto.cn/",
    "https://v1.hitokoto.cn/?c=d&c=i",
  ]);
});
