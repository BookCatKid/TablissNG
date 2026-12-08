import { expect, test } from "@playwright/test";

import { closeExtension, launchExtension } from "./extensionHarness";
import {
  addWidget,
  closeSettings,
  expandWidgetSettings,
  widgetSettingsFieldset,
} from "./helpers";

for (const initiallyGranted of [true, false]) {
  test(`Top Sites queries once with permission ${initiallyGranted ? "already granted" : "requested"}`, async () => {
    const session = await launchExtension();
    const { page } = session;

    try {
      // Stub only the browser API boundary; keep the real widget, useApi,
      // database subscriptions, and React renders to exercise the cache loop.
      await page.addInitScript((granted) => {
        let calls = 0;
        const apis = [chrome];
        if (typeof browser !== "undefined") apis.push(browser);
        for (const api of apis) {
          const originalContains = api.permissions.contains.bind(
            api.permissions,
          );
          api.permissions.contains = (details, callback) => {
            if (!details.permissions?.includes("topSites")) {
              return originalContains(details, callback);
            }
            if (callback) callback(granted);
            else return Promise.resolve(granted);
          };
          api.permissions.request = (_details, callback) => {
            granted = true;
            if (callback) callback(true);
            else return Promise.resolve(true);
          };
          api.topSites = {
            get: (callback) => {
              document.documentElement.dataset.topSitesCalls = String(++calls);
              // Bound the broken implementation so a regression cannot freeze
              // the test browser with an endless stream of cache updates.
              const result = new Promise((resolve) => {
                if (calls > 10) return;
                setTimeout(
                  () =>
                    resolve([
                      { url: "https://example.com/", title: "Regression site" },
                    ]),
                  0,
                );
              });
              if (callback) void result.then(callback);
              else return result;
            },
          };
        }
      }, initiallyGranted);
      await page.reload();
      await expect(page.locator(".Dashboard")).toBeVisible();

      await addWidget(page, "widget/topSites");
      await closeSettings(page);
      if (!initiallyGranted) {
        const request = page.getByRole("button", {
          name: "Top Sites permission required for this widget (click to request)",
        });
        await expect(request).toBeVisible();
        await expect(page.locator("html")).not.toHaveAttribute(
          "data-top-sites-calls",
        );
        await request.click();
      }
      await expect(page.locator(".Links .Link-name")).toContainText([
        "Regression site",
      ]);

      await addWidget(page, "widget/notes");
      await expandWidgetSettings(page, "Top Sites");
      const settings = widgetSettingsFieldset(page, "Top Sites");
      await settings.locator('input[type="number"]').first().fill("2");
      await settings.locator('input[type="number"]').first().blur();
      await closeSettings(page);
      // Observe a quiet interval after both cache and settings updates.
      await page.waitForTimeout(1100);
      await expect(page.locator("html")).toHaveAttribute(
        "data-top-sites-calls",
        "1",
      );
      await expect(
        page.locator('.Links .Link[href="https://example.com/"]'),
      ).toBeVisible();

      await addWidget(page, "widget/topSites");
      await closeSettings(page);
      await expect(
        page.locator('.Links .Link[href="https://example.com/"]'),
      ).toHaveCount(2);
      await page.waitForTimeout(1100);
      await expect(page.locator("html")).toHaveAttribute(
        "data-top-sites-calls",
        "2",
      );
    } finally {
      await closeExtension(session);
    }
  });
}
