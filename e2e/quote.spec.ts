import { expect, type Route, test } from "@playwright/test";

import { addWidget, expandWidgetSettings } from "./helpers";

const hitokoto = "https://v1.hitokoto.cn/**";
const loading = '.Overlay [title="Loading new content"]';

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

test("keeps a matching quote on failure and retries after one minute", async ({
  page,
}) => {
  let requests = 0;
  await page.route(hitokoto, (route) => {
    requests++;
    if (requests === 2) return route.fulfill({ status: 503 });
    return route.fulfill({ json: { hitokoto: `Quote ${requests}` } });
  });
  await page.getByLabel("Hitokoto (Chinese quotes)").check();
  const quote = page.locator(".Quote");
  await expect(quote).toContainText("Quote 1");

  await page.clock.fastForward(3_600_000);
  await expect.poll(() => requests).toBe(2);
  await expect(page.locator(loading)).toHaveCount(0);
  await page.clock.fastForward(59_000);
  await expect(quote).toContainText("Quote 1");
  expect(requests).toBe(2);
  await page.clock.fastForward(1000);
  await expect(quote).toContainText("Quote 3");
});

test("debounces filters and drops the previous selection's error and retry", async ({
  page,
}) => {
  const pending: Route[] = [];
  await page.route(hitokoto, (route) => {
    if (!new URL(route.request().url()).search) {
      return route.fulfill({ status: 429 });
    }
    pending.push(route);
  });
  await page.getByLabel("Hitokoto (Chinese quotes)").check();
  const quote = page.locator(".Quote");
  await expect(quote).toContainText("Couldn't load a quote");
  await page.clock.fastForward(58_000);

  const literature = page.getByLabel("Literature", { exact: true });
  await literature.check();
  await page.clock.runFor(250);
  await page.getByLabel("Poetry").check();
  await page.clock.runFor(500);
  await expect.poll(() => pending.length).toBe(1);
  expect(pending[0].request().url()).toBe("https://v1.hitokoto.cn/?c=d&c=i");
  await expect(quote).toHaveCount(0);
  await page.clock.fastForward(2000);
  await pending[0].fulfill({ json: { hitokoto: "Filtered quote" } });
  await expect(quote).toContainText("Filtered quote");

  await literature.uncheck();
  await literature.check();
  await page.clock.runFor(500);
  await expect(page.locator(loading)).toHaveCount(0);
  await expect(quote).toContainText("Filtered quote");
  expect(pending).toHaveLength(1);
});

test("hides the previous source and ignores a response that arrives last", async ({
  page,
}) => {
  let delayed!: Route;
  await page.route(
    "https://raw.githubusercontent.com/dwyl/quotes/**",
    (route) => {
      delayed = route;
    },
  );
  await page.route(hitokoto, (route) =>
    route.fulfill({ json: { hitokoto: "Latest quote" } }),
  );
  await page.getByLabel("Quotes from 'dwyl'").check();
  await expect.poll(() => delayed).toBeDefined();
  const quote = page.locator(".Quote");
  await expect(quote).toHaveCount(0);

  await page.getByLabel("Hitokoto (Chinese quotes)").check();
  await expect(quote).toContainText("Latest quote");
  await delayed.fulfill({ json: [{ text: "Late quote" }] });
  await expect(page.locator(loading)).toHaveCount(0);
  await expect(quote).toContainText("Latest quote");
});
