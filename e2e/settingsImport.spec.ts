import { readFile } from "node:fs/promises";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import {
  expandWidgetSettings,
  openSettings,
  selectBackground,
} from "./helpers";

async function exportSettings(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByText("export", { exact: true }).click();
  return JSON.parse(await readFile((await (await download).path())!, "utf8"));
}

async function importSettings(page: Page, contents: string) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Import", { exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "settings.json",
    mimeType: "application/json",
    buffer: Buffer.from(contents),
  });
}

async function uploadedFiles(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("tabliss/cache", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const values = await new Promise<unknown[]>((resolve, reject) => {
        const request = db
          .transaction("changes")
          .objectStore("changes")
          .getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const files = values.flatMap((value) => {
        const items = (value as { items?: unknown[] } | null)?.items;
        return Array.isArray(items)
          ? items.filter((item): item is File => item instanceof File)
          : [];
      });
      return Promise.all(
        files.map(async (file) => ({
          name: file.name,
          type: file.type,
          bytes: Array.from(new Uint8Array(await file.arrayBuffer())),
        })),
      );
    } finally {
      db.close();
    }
  });
}

test("legacy joke categories recover and can be changed", async ({ page }) => {
  await page.route("https://api.unsplash.com/**", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("https://v2.jokeapi.dev/joke/**", (route) => {
    const category = new URL(route.request().url()).pathname.split("/").pop();
    return route.fulfill({
      json: { error: false, type: "single", joke: category },
    });
  });
  await page.goto("/");
  await openSettings(page);
  const settings = await exportSettings(page);
  settings["widget/jokes"] = {
    id: "jokes",
    key: "widget/joke",
    order: 2,
    display: { position: "middleCentre" },
  };
  // Older releases serialized a Set as an empty object.
  settings["data/jokes"] = { categories: {} };
  await importSettings(page, JSON.stringify(settings));
  const joke = page.locator(".joke-container");
  await expect(joke).toHaveText("any");
  await openSettings(page);
  await expandWidgetSettings(page, "Jokes");
  await expect(page.getByLabel("Any", { exact: true })).toBeChecked();
  await page.getByLabel("Programming", { exact: true }).check();
  await expect(joke).toHaveText("programming");
  expect((await exportSettings(page))["data/jokes"].categories).toEqual([
    "programming",
  ]);
});

test("rejects invalid imports and migrates legacy settings without changing local files", async ({
  page,
}) => {
  await page.goto("/");
  await selectBackground(page, "background/image");
  const buffer = await readFile(path.join(__dirname, "fixtures", "pixel.png"));
  await page.locator(".MediaSettings input[type='file']").setInputFiles([
    { name: "first.png", mimeType: "image/png", buffer },
    { name: "second.png", mimeType: "image/png", buffer },
  ]);
  await expect(page.locator(".media-count")).toContainText("2 media uploaded");
  const expectedFiles = ["first.png", "second.png"].map((name) => ({
    name,
    type: "image/png",
    bytes: Array.from(buffer),
  }));
  await expect.poll(() => uploadedFiles(page)).toEqual(expectedFiles);
  const original = await exportSettings(page);

  for (const invalid of [
    "{",
    "null",
    "[]",
    '{"version":4}',
    '{"version":3}',
    JSON.stringify({ ...original, background: null }),
    JSON.stringify({ ...original, timeZone: "bad/timeZone" }),
    '{"backgrounds":[]}',
  ]) {
    const dialog = page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.message()).toContain("Invalid import file:");
      await dialog.accept();
    });
    await importSettings(page, invalid);
    await dialog;
    expect(await exportSettings(page)).toEqual(original);
    expect(await uploadedFiles(page)).toEqual(expectedFiles);
  }

  const legacy = {
    backgrounds: [{ ...original.background, active: true }],
    widgets: [],
    data: {
      [original.background.id]:
        original[`data/${original.background.id}`] || {},
    },
    locale: "en",
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    await importSettings(page, JSON.stringify(legacy));
    await expect(page.locator(".media-count")).toContainText(
      "2 media uploaded",
    );
    const migrated = await exportSettings(page);
    expect(migrated.version).toBe(3);
    expect(migrated["widget/default-time"]).toBeNull();
    expect(migrated["widget/default-greeting"]).toBeNull();
    expect(migrated.background.id).toBe(original.background.id);
    expect(await uploadedFiles(page)).toEqual(expectedFiles);
    await page.reload();
    await openSettings(page);
    await expect(page.locator(".media-count")).toContainText(
      "2 media uploaded",
    );
    expect(await uploadedFiles(page)).toEqual(expectedFiles);
  }

  // Settings from another installation have a different media ID. Keep the
  // local collection reachable without duplicating its stored files.
  const foreign = {
    ...original,
    background: { ...original.background, id: "foreign-media" },
  };
  foreign["data/foreign-media"] = { paused: true, timeout: 600 };
  delete foreign[`data/${original.background.id}`];
  await importSettings(page, JSON.stringify(foreign));
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const request = indexedDB.open("tabliss/config", 1);
          request.onsuccess = () => resolve(request.result);
        });
        try {
          return await new Promise<unknown>((resolve) => {
            const request = db
              .transaction("changes")
              .objectStore("changes")
              .get("data/foreign-media");
            request.onsuccess = () => resolve(request.result);
          });
        } finally {
          db.close();
        }
      }),
    )
    .toEqual({ paused: true, timeout: 600 });
  await page.reload();
  await openSettings(page);
  await expect(page.locator(".media-count")).toContainText("2 media uploaded");
  const imported = await exportSettings(page);
  expect(imported.background.id).toBe("foreign-media");
  expect(imported["data/foreign-media"]).toEqual({
    paused: true,
    timeout: 600,
  });
  expect(await uploadedFiles(page)).toEqual(expectedFiles);

  page.once("dialog", (dialog) => dialog.accept());
  await page
    .locator(".Settings a")
    .filter({ hasText: /^reset$/i })
    .click();
  await expect.poll(() => uploadedFiles(page)).toEqual([]);
  await selectBackground(page, "background/image");
  await expect(page.locator(".media-count")).toContainText("0 media uploaded");
});
