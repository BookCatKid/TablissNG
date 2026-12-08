import { expect, type Page, test } from "@playwright/test";

import type { WidgetDisplay } from "../src/db/state";
import { closeSettings, expandWidgetSettings, openSettings } from "./helpers";

const longQuote =
  "It is not the critic who counts; not the man who points out how the strong man stumbles, or where the doer of deeds could have done them better. The credit belongs to the man who is actually in the arena, whose face is marred by dust and sweat and blood; who strives valiantly; who errs, who comes short again and again, because there is no effort without error and shortcoming.";

async function seedQuote(
  page: Page,
  options: {
    quote?: string;
    author?: string;
    maxWidth?: number;
    display?: Partial<WidgetDisplay>;
    highlighting?: boolean;
  } = {},
) {
  await page.route("**/__quote_fixture__", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("/__quote_fixture__");
  await page.evaluate(
    async (options) => {
      const write = (name: string, entries: [string, unknown][]) =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open(name, 1);
          request.onupgradeneeded = () =>
            request.result.createObjectStore("changes");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const connection = request.result;
            const transaction = connection.transaction("changes", "readwrite");
            for (const [key, value] of entries)
              transaction.objectStore("changes").put(value, key);
            transaction.oncomplete = () => {
              connection.close();
              resolve();
            };
            transaction.onabort = () => reject(transaction.error);
          };
        });
      await write("tabliss/config", [
        [
          "background",
          { id: "background", key: "background/colour", display: {} },
        ],
        ["data/background", { colour: "#15161e" }],
        ["widget/default-time", null],
        ["widget/default-greeting", null],
        ["highlightingEnabled", options.highlighting ?? true],
        [
          "widget/quote-test",
          {
            id: "quote-test",
            key: "widget/quote",
            order: 0,
            display: {
              position: "middleCentre",
              fontSize: 24,
              ...options.display,
            },
          },
        ],
        [
          "data/quote-test",
          {
            category: "quotable",
            timeout: 86400000,
            ...(options.maxWidth === undefined
              ? {}
              : { maxWidth: options.maxWidth }),
          },
        ],
      ]);
      await write("tabliss/cache", [
        [
          "quote-test",
          {
            quote: options.quote,
            author: options.author,
            timestamp: Date.now(),
          },
        ],
      ]);
    },
    { quote: longQuote, author: "Theodore Roosevelt", ...options },
  );
  await page.goto("/");
  await expect(page.locator(".QuoteContent")).toBeVisible();
}

async function dragSelect(page: Page) {
  const points = await page.locator(".QuoteContent").evaluate((element) => {
    const node = element.firstChild!;
    const first = document.createRange();
    first.setStart(node, 0);
    first.setEnd(node, 1);
    const last = document.createRange();
    last.setStart(
      element.lastChild!,
      element.lastChild!.textContent!.length - 1,
    );
    last.setEnd(element.lastChild!, element.lastChild!.textContent!.length);
    const start = first.getBoundingClientRect();
    const end = last.getBoundingClientRect();
    return {
      x1: start.left + 0.5,
      y1: start.top + start.height / 2,
      x2: end.right - 0.5,
      y2: end.top + end.height / 2,
    };
  });
  await page.mouse.move(points.x1, points.y1);
  await page.mouse.down();
  await page.mouse.move(points.x2, points.y2, { steps: 20 });
  await page.mouse.up();
}

test("long quotes grow naturally without a hover scrollbar and can be selected and copied", async ({
  page,
}) => {
  await seedQuote(page, { maxWidth: 35 });
  const quote = page.locator(".Quote");
  const before = await quote.boundingBox();
  expect(before!.height).toBeGreaterThan(page.viewportSize()!.height / 3);
  await quote.hover();
  expect(await quote.boundingBox()).toEqual(before);
  expect(
    await quote.evaluate((element) => ({
      overflow: getComputedStyle(element).overflowY,
      clipped: element.scrollHeight > element.clientHeight,
    })),
  ).toEqual({ overflow: "visible", clipped: false });
  await dragSelect(page);
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe(`“${longQuote}”`);
  // Use native keyboard copying/pasting, not programmatic selection or clipboard writes.
  await page.keyboard.press("ControlOrMeta+c");
  await page.evaluate(() => {
    const input = document.createElement("textarea");
    input.id = "paste-target";
    input.style.cssText = "position:fixed;top:0;left:0;z-index:99999";
    document.body.append(input);
  });
  await page.locator("#paste-target").focus();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(page.locator("#paste-target")).toHaveValue(`“${longQuote}”`);
});

for (const position of ["middleCentre", "free"] as const) {
  test(`quotes wrap within the viewport in ${position} positioning, including scaled text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedQuote(page, {
      quote:
        "A long line wraps naturally, even when its widget has been scaled up.",
      maxWidth: 120,
      display: {
        position,
        scale: 1.5,
        fontSize: 30,
        xPercent: 50,
        yPercent: 50,
      },
    });
    const quote = page.locator(".Quote");
    await expect
      .poll(async () => (await quote.boundingBox())!.x)
      .toBeGreaterThanOrEqual(0);
    const box = (await quote.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    expect(
      await quote.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
  });
}

test("line width defaults for existing widgets, can be changed, and survives reload", async ({
  page,
}) => {
  await seedQuote(page);
  const before = (await page.locator(".Quote").boundingBox())!.width;
  await openSettings(page);
  await expandWidgetSettings(page, "Quotes");
  const width = page.getByLabel("Maximum line width (characters)");
  await expect(width).toHaveValue("50");
  await width.fill("30");
  await closeSettings(page);
  expect((await page.locator(".Quote").boundingBox())!.width).toBeLessThan(
    before,
  );
  await page.reload();
  await openSettings(page);
  await expandWidgetSettings(page, "Quotes");
  await expect(width).toHaveValue("30");
  await width.fill("");
  await width.blur();
  await expect(width).toHaveValue("50");
});

test("unbroken text wraps and missing authors leave no empty attribution", async ({
  page,
}) => {
  await seedQuote(page, {
    quote: "abcdefghij".repeat(50),
    author: "",
    maxWidth: 30,
  });
  await expect(page.locator(".QuoteAuthor")).toHaveCount(0);
  expect(
    await page
      .locator(".Quote")
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
});

test("disabling text highlighting is respected", async ({ page }) => {
  await seedQuote(page, {
    quote: "Ordinary selectable text.",
    highlighting: false,
  });
  await dragSelect(page);
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("");
});

test("position editing drags the quote instead of selecting its text", async ({
  page,
}) => {
  await seedQuote(page, {
    quote: "Move this quote, then select it.",
    display: {
      position: "free",
      xPercent: 50,
      yPercent: 50,
      isEditingPosition: true,
    },
  });
  const widget = page.locator(".Widget", { has: page.locator(".Quote") });
  await expect(widget).toHaveClass(/drag-selected/);
  const before = (await widget.boundingBox())!;
  await page.mouse.move(
    before.x + before.width / 2,
    before.y + before.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    before.x + before.width / 2 + 80,
    before.y + before.height / 2 + 40,
    { steps: 20 },
  );
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("");
  await expect
    .poll(async () => (await widget.boundingBox())!.x)
    .toBeGreaterThan(before.x + 50);
  await page
    .getByRole("button", { name: "Save Position", exact: true })
    .click();
  await expect(widget).not.toHaveClass(/drag-selected/);
  const after = (await widget.boundingBox())!;
  await page.reload();
  await expect
    .poll(async () => (await widget.boundingBox())?.x)
    .toBeCloseTo(after.x, 0);
  await dragSelect(page);
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe("“Move this quote, then select it.”");
});

for (const xPercent of [0, 100]) {
  test(`scaled free quotes remain visible at the ${xPercent === 0 ? "left" : "right"} edge`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedQuote(page, {
      quote:
        "A long line wraps naturally, even when its widget has been scaled up.",
      maxWidth: 120,
      display: {
        position: "free",
        scale: 1.5,
        fontSize: 30,
        xPercent,
        yPercent: 50,
      },
    });
    const quote = page.locator(".Quote");
    const fits = () =>
      quote.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth;
      });
    await expect.poll(fits).toBe(true);
    await page.setViewportSize({ width: 320, height: 844 });
    await expect.poll(fits).toBe(true);
    await page.reload();
    await expect.poll(fits).toBe(true);
  });
}

test("quotes taller than the screen can be read in full without a dashboard scrollbar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 600 });
  const quote = longQuote.repeat(4);
  await seedQuote(page, {
    quote,
    maxWidth: 10,
    display: { position: "free", scale: 1.5, xPercent: 0, yPercent: 100 },
  });
  const readFull = page.getByRole("button", { name: "Read full quote" });
  await expect(readFull).toBeVisible();
  const box = (await page.locator(".Quote").boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(600);
  await readFull.click();
  const dialog = page.getByRole("dialog", { name: "Full quote" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("blockquote")).toHaveText(`“${quote}”`);
  await dialog
    .locator("blockquote")
    .click({ clickCount: 3, position: { x: 15, y: 10 } });
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString().trim()))
    .toBe(`“${quote}”`);
  await page.keyboard.press("ControlOrMeta+c");
  await dialog.evaluate((element) => {
    const input = document.createElement("textarea");
    input.id = "paste-full-quote";
    element.append(input);
    input.focus();
  });
  await page.keyboard.press("ControlOrMeta+v");
  await expect
    .poll(async () =>
      (await page.locator("#paste-full-quote").inputValue()).trim(),
    )
    .toBe(`“${quote}”`);
  await page
    .locator("#paste-full-quote")
    .evaluate((element) => element.remove());
  await dialog.locator(".QuoteDialogAuthor").scrollIntoViewIfNeeded();
  const author = (await dialog.locator(".QuoteDialogAuthor").boundingBox())!;
  expect(author.y).toBeGreaterThanOrEqual(0);
  expect(author.y + author.height).toBeLessThanOrEqual(600);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(readFull).toBeFocused();
  await readFull.click();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).not.toBeVisible();
});
