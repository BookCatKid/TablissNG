import { readFile } from "node:fs/promises";
import path from "node:path";

import { expect, test } from "@playwright/test";

import { closeExtension, launchExtension } from "./extensionHarness";
import { openSettings, selectBackground } from "./helpers";

test("synced media IDs preserve each device's own local uploads", async () => {
  const first = await launchExtension();
  const second = await launchExtension();
  try {
    const buffer = await readFile(path.join(__dirname, "fixtures/pixel.png"));
    for (const [session, name] of [
      [first, "first.png"],
      [second, "second.png"],
    ] as const) {
      await selectBackground(session.page, "background/image");
      await session.page
        .locator('.MediaSettings input[type="file"]')
        .setInputFiles({ name, mimeType: "image/png", buffer });
      await expect(session.page.locator(".media-count")).toContainText(
        "1 media uploaded",
      );
    }
    async function checkLocalFiles() {
      for (const [session, name] of [
        [first, "first.png"],
        [second, "second.png"],
      ] as const) {
        await expect
          .poll(() =>
            session.page.evaluate(async () => {
              const db = await new Promise<IDBDatabase>((resolve) => {
                const request = indexedDB.open("tabliss/cache", 1);
                request.onsuccess = () => resolve(request.result);
              });
              try {
                const value = await new Promise<{ items: File[] }>(
                  (resolve) => {
                    const request = db
                      .transaction("changes")
                      .objectStore("changes")
                      .get("background/image");
                    request.onsuccess = () => resolve(request.result);
                  },
                );
                return value?.items.map((file) => file.name);
              } finally {
                db.close();
              }
            }),
          )
          .toEqual([name]);
      }
    }
    await checkLocalFiles();
    await expect
      .poll(() =>
        second.page.evaluate(
          async () =>
            (await chrome.storage.sync.get("tabliss/config/background"))[
              "tabliss/config/background"
            ]?.key,
        ),
      )
      .toBe("background/image");
    await expect
      .poll(() =>
        first.page.evaluate(
          async () =>
            (await chrome.storage.sync.get("tabliss/config/background"))[
              "tabliss/config/background"
            ]?.key,
        ),
      )
      .toBe("background/image");
    const synced = await first.page.evaluate(() =>
      chrome.storage.sync.get(null),
    );
    // Deliver settings as the browser does, without calling importStore.
    await second.page.evaluate(
      (settings) => chrome.storage.sync.set(settings),
      synced,
    );
    await second.page.reload();
    await openSettings(second.page);
    await expect(second.page.locator(".media-count")).toContainText(
      "1 media uploaded",
    );
    await checkLocalFiles();
  } finally {
    await closeExtension(first);
    await closeExtension(second);
  }
});
