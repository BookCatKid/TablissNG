import { readFile } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { claimMediaCacheId } from "../src/db/mediaCacheStorage";
import { openSettings } from "./helpers";

test.beforeEach(async ({ context }) => {
  await context.route("**/migration-fixture.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Migration fixture</title>",
    }),
  );
});

for (const [legacyDatabase, raw, preserveNew] of [
  [false, false, false],
  [false, true, false],
  [true, false, false],
  [true, true, false],
  [true, true, true],
]) {
  test(`restores ${raw ? "raw" : "structured"} uploads from the ${legacyDatabase ? "legacy" : "current"} database${preserveNew ? " without overwriting newer uploads" : ""}`, async ({
    page,
  }) => {
    // Seed storage before the application starts, as on a real upgrade.
    await page.goto("/migration-fixture.html");
    const bytes = Array.from(
      await readFile(path.join(__dirname, "fixtures/pixel.png")),
    );
    await page.evaluate(
      async ({ legacyDatabase, raw, preserveNew, bytes }) => {
        const background = {
          id: "foreign-synced-id",
          key: "background/image",
          display: {},
        };
        const file = new File([new Uint8Array(bytes)], "old-wallpaper.png", {
          type: "image/png",
        });
        const collection = raw
          ? [file]
          : { items: [file], cursor: 0, rotated: 1, deps: [] };
        const write = (
          name: string,
          version: number,
          storeName: string,
          entries: [string, unknown][],
        ) =>
          new Promise<void>((resolve, reject) => {
            const request = indexedDB.open(name, version);
            request.onupgradeneeded = () =>
              request.result.createObjectStore(storeName);
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const connection = request.result;
              const transaction = connection.transaction(
                storeName,
                "readwrite",
              );
              for (const [key, value] of entries)
                transaction.objectStore(storeName).put(value, key);
              transaction.oncomplete = () => {
                connection.close();
                resolve();
              };
              transaction.onabort = () => {
                connection.close();
                reject(transaction.error);
              };
            };
          });
        if (legacyDatabase) {
          localStorage.setItem(
            "tabliss/data/persist:data",
            JSON.stringify({
              backgrounds: [{ ...background, active: true }],
              widgets: [],
              data: {},
            }),
          );
          await write("tabliss", 3, "cache", [
            [
              "persist:cache",
              {
                "old-local-id": collection,
                "unused-api": {
                  items: [{ url: "https://example.com/remote.jpg" }],
                },
              },
            ],
          ]);
          if (preserveNew) {
            await write("tabliss/cache", 1, "changes", [
              [
                "background/image",
                {
                  items: [
                    new File([new Uint8Array(bytes)], "new-wallpaper.png", {
                      type: "image/png",
                    }),
                  ],
                  cursor: 0,
                  rotated: 1,
                  deps: [],
                },
              ],
            ]);
          }
        } else {
          await write("tabliss/config", 1, "changes", [
            ["background", background],
          ]);
          await write("tabliss/cache", 1, "changes", [
            ["old-local-id", collection],
          ]);
        }
      },
      { legacyDatabase, raw, preserveNew, bytes },
    );
    await page.goto("/");
    await expect(page.locator(".Dashboard .Image")).toBeVisible();
    await openSettings(page);
    await expect(page.locator(".media-count")).toContainText(
      "1 media uploaded",
    );
    const savedFiles = () =>
      page.evaluate(async () => {
        const connection = await new Promise<IDBDatabase>((resolve) => {
          const request = indexedDB.open("tabliss/cache", 1);
          request.onsuccess = () => resolve(request.result);
        });
        const read = (key: string) =>
          new Promise<unknown>((resolve) => {
            const request = connection
              .transaction("changes")
              .objectStore("changes")
              .get(key);
            request.onsuccess = () => resolve(request.result);
          });
        try {
          const id = await read("background/image/cache-id");
          const value = (await read(id as string)) as
            { items: File[] } | File[] | undefined;
          const files = Array.isArray(value) ? value : (value?.items ?? []);
          return Promise.all(
            files.map(async (file) => ({
              name: file.name,
              bytes: Array.from(new Uint8Array(await file.arrayBuffer())),
            })),
          );
        } finally {
          connection.close();
        }
      });
    await expect.poll(savedFiles).toEqual([
      {
        name: preserveNew ? "new-wallpaper.png" : "old-wallpaper.png",
        bytes,
      },
    ]);
    await page.reload();
    await expect(page.locator(".Dashboard .Image")).toBeVisible();
    expect(await savedFiles()).toEqual([
      { name: preserveNew ? "new-wallpaper.png" : "old-wallpaper.png", bytes },
    ]);
  });
}

test("simultaneous tabs claim one collection and retain it on reload", async ({
  context,
  page,
}) => {
  await page.goto("/migration-fixture.html");
  const second = await context.newPage();
  await second.goto("/migration-fixture.html");
  const selected = await Promise.all([
    page.evaluate(claimMediaCacheId, { candidate: "first", firefox: false }),
    second.evaluate(claimMediaCacheId, { candidate: "second", firefox: false }),
  ]);
  expect(selected[0]).toBe(selected[1]);
  await second.reload();
  expect(
    await second.evaluate(claimMediaCacheId, {
      candidate: "third",
      firefox: false,
    }),
  ).toBe(selected[0]);
});

test("a blocked legacy upgrade shows a recoverable error and preserves uploads for retry", async ({
  context,
  page,
}) => {
  await page.goto("/migration-fixture.html");
  const oldTab = await context.newPage();
  await oldTab.goto("/migration-fixture.html");
  const bytes = Array.from(
    await readFile(path.join(__dirname, "fixtures/pixel.png")),
  );
  await oldTab.evaluate(async (bytes) => {
    localStorage.setItem(
      "tabliss/data/persist:data",
      JSON.stringify({
        backgrounds: [
          { id: "legacy", key: "background/image", display: {}, active: true },
        ],
        widgets: [],
        data: {},
      }),
    );
    await new Promise<void>((resolve) => {
      const open = indexedDB.open("tabliss", 2);
      open.onupgradeneeded = () => open.result.createObjectStore("cache");
      open.onsuccess = () => {
        // Keep this connection open until the old tab closes.
        Reflect.set(window, "legacyConnection", open.result);
        open.result.onversionchange = () =>
          Reflect.set(window, "upgradeRequested", true);
        const tx = open.result.transaction("cache", "readwrite");
        tx.objectStore("cache").put(
          {
            legacy: [
              new File([new Uint8Array(bytes)], "legacy.png", {
                type: "image/png",
              }),
            ],
          },
          "persist:cache",
        );
        tx.oncomplete = () => resolve();
      };
    });
  }, bytes);
  await page.goto("/");
  await expect
    .poll(() => oldTab.evaluate(() => Reflect.get(window, "upgradeRequested")))
    .toBe(true);
  await expect(
    page.getByText("Couldn’t restore all data", { exact: true }),
  ).toBeVisible();
  await page.locator(".Modal-container").click({ position: { x: 3, y: 3 } });
  await expect(page.locator(".Modal-container")).toHaveCount(0);
  await expect(page.locator(".Dashboard")).toBeVisible();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("tabliss/data/persist:data"),
    ),
  ).not.toBeNull();
  await oldTab.close();
  await page.reload();
  await expect(page.locator(".Dashboard .Image")).toBeVisible();
  await openSettings(page);
  await expect(page.locator(".media-count")).toContainText("1 media uploaded");
});

test("retains legacy settings until the replacement transaction commits", async ({
  page,
}) => {
  await page.goto("/migration-fixture.html");
  const key = "tabliss/data/persist:data";
  const original = JSON.stringify({
    version: 3,
    background: { id: "legacy", key: "background/colour", display: {} },
    accent: "#123456",
  });
  await page.evaluate(
    ({ key, original }) => localStorage.setItem(key, original),
    { key, original },
  );
  await page.addInitScript(() => {
    if (sessionStorage.getItem("failed")) return;
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = transaction.apply(this, args);
      if (this.name === "tabliss/config" && tx.mode === "readwrite") {
        if (sessionStorage.getItem("failed")) {
          tx.addEventListener("complete", () =>
            sessionStorage.setItem("saved", "1"),
          );
          return tx;
        }
        sessionStorage.setItem("failed", "1");
        queueMicrotask(() => tx.abort());
      }
      return tx;
    };
  });
  await page.goto("/");
  await expect(
    page.getByText("Couldn't save settings", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    original,
  );
  await page.locator(".Modal-container").click({ position: { x: 3, y: 3 } });
  await page.keyboard.press("w");
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("saved")))
    .toBe("1");
  await page.reload();
  await expect(page.locator(".Dashboard")).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), key),
  ).toBeNull();
  await page.reload();
  await expect(page.locator("body")).toHaveCSS("--accent-color", "#123456");
});
