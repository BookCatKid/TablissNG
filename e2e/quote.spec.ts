import { expect, test } from "@playwright/test";

import { addWidget, expandWidgetSettings } from "./helpers";

const hitokoto = "https://v1.hitokoto.cn/**";

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.route("https://api.unsplash.com/**", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("**/quotes/random?limit=1", (route) =>
    route.fulfill({ json: [{ content: "Quotable result" }] }),
  );
  await page.goto("/");
  await addWidget(page, "widget/quote");
  await expandWidgetSettings(page, "Quotes");
  await expect(page.locator(".Quote")).toContainText("Quotable result");
  await page.clock.pauseAt(new Date(Date.now() + 1000));
});

test("combines rapid Hitokoto category changes into one request", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route(hitokoto, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ json: { hitokoto: `Quote ${requests.length}` } });
  });
  await page.getByLabel("Hitokoto (Chinese quotes)").check();
  await expect(page.locator(".Quote")).toContainText("Quote 1");
  await page.getByLabel("Literature", { exact: true }).check();
  await page.clock.runFor(250);
  await page.getByLabel("Poetry").check();
  await page.clock.runFor(500);
  await expect(page.locator(".Quote")).toContainText("Quote 2");
  expect(requests).toEqual([
    "https://v1.hitokoto.cn/",
    "https://v1.hitokoto.cn/?c=d&c=i",
  ]);
});
