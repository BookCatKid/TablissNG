import { expect, test } from "@playwright/test";

import { addWidget, expandWidgetSettings } from "./helpers";

test("switching joke languages cancels the previous request", async ({
  page,
}) => {
  const url = "https://v2.jokeapi.dev/joke/**";
  await page.route(url, (route) => {
    if (route.request().url().includes("lang=fr")) {
      return route.fulfill({ json: { type: "single", joke: "Bonjour" } });
    }
  });
  await page.goto("/");
  const pending = page.waitForRequest(url);
  await addWidget(page, "widget/joke");
  const first = await pending;
  const cancelled = page.waitForEvent(
    "requestfailed",
    (request) => request === first,
  );
  await page.locator('label:has-text("Language") select').selectOption("fr");
  await expect(page.locator(".joke-container")).toHaveText("Bonjour");
  await cancelled;
});

test("a failed palette refresh keeps the last colors and retries", async ({
  page,
}) => {
  await page.clock.install();
  let calls = 0;
  await page.route("**://colormind.io/api/", (route) => {
    calls++;
    if (calls === 2) return route.fulfill({ status: 503 });
    return route.fulfill({ json: { result: [[calls, 2, 3]] } });
  });
  await page.goto("/");
  await addWidget(page, "widget/palette");
  const color = page.locator(".Palette .Color").first();
  await expect(color).toHaveCSS("background-color", "rgb(1, 2, 3)");
  await expandWidgetSettings(page, "Random Color Palettes");
  await page.getByText("Generate new palette").click();
  await expect.poll(() => calls).toBe(2);
  await expect(color).toHaveCSS("background-color", "rgb(1, 2, 3)");
  await page.clock.fastForward(60_001);
  await expect(color).toHaveCSS("background-color", "rgb(3, 2, 3)");
});

test("every new tab fetches rates once even with a fresh cache", async ({
  page,
}) => {
  await page.clock.install();
  let calls = 0;
  await page.route("https://api.coingecko.com/api/v3/simple/price**", (route) =>
    route.fulfill({ json: { bitcoin: { usd: ++calls } } }),
  );
  await page.goto("/");
  await addWidget(page, "widget/currencyRates");
  const rate = page.locator(".currency-rate-value").first();
  await expect(rate).toContainText("1 USD");
  await expandWidgetSettings(page, "Currency Rates");
  await page.getByLabel("Refresh interval").selectOption("0");
  await page.clock.fastForward(600_000);
  expect(calls).toBe(1);
  await page.reload();
  await expect(rate).toContainText("2 USD");
  await page.clock.fastForward(600_000);
  expect(calls).toBe(2);
});

test("switching units never shows a Celsius result as Fahrenheit", async ({
  page,
}) => {
  await page.route("**/api.open-meteo.com/v1/forecast**", (route) => {
    if (route.request().url().includes("fahrenheit"))
      return route.fulfill({ status: 503 });
    return route.fulfill({
      json: {
        hourly: {
          time: [1],
          temperature_2m: [12],
          apparent_temperature: [5],
          relativehumidity_2m: [8],
          weathercode: [0],
        },
        daily: { time: [] },
      },
    });
  });
  await page.goto("/");
  await addWidget(page, "widget/weather");
  await expandWidgetSettings(page, "Weather");
  await page.getByText("Enter coordinates").click();
  await page.locator("#LocationInput__latitude").fill("0");
  await page.locator("#LocationInput__longitude").fill("40");
  await expect(page.locator(".Weather .summary")).toContainText("12");
  const switched = page.waitForResponse((r) => r.url().includes("fahrenheit"));
  await page.getByLabel("Imperial units").check();
  await switched;
  await expect(page.locator(".Weather")).toHaveText("-");
});
