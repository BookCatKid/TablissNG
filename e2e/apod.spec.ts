import path from "node:path";

import { expect, test } from "@playwright/test";

import archivedMedia from "./fixtures/apod.json";
import { closeSettings, openSettings, selectBackground } from "./helpers";

const endpoint = "https://science.nasa.gov/wp-json/wp/v2/apod-basic";
const imageUrl = "https://assets.science.nasa.gov/apod-test.jpg";
const entry = {
  date: "2026-09-30",
  title: "Arp 78 &amp; Friends",
  permalink: "https://science.nasa.gov/image-article/arp-78/",
  url: "https://science.nasa.gov/image-article/arp-78/",
  hdurl: imageUrl,
  media_type: "image",
  copyright: '<a href="https://example.com/">Robert Eder &amp; Friends</a>',
};

test.beforeEach(async ({ page }) => {
  // Keep startup network errors from satisfying the APOD error indicator early.
  await page.route("https://api.unsplash.com/**", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("https://assets.science.nasa.gov/**", (route) =>
    route.fulfill({
      path: path.join(__dirname, "fixtures", "pixel.png"),
      contentType: "image/png",
    }),
  );
  await page.route("https://api.nasa.gov/planetary/apod**", (route) =>
    route.fulfill({ status: 500, json: { code: 500 } }),
  );
});

test("loads APOD images with creator credits and a search fallback for unlinked creators", async ({
  page,
}) => {
  const creditPrefix =
    '<b>Image Credit &amp; <a href="https://apod.nasa.gov/apod/lib/about_apod.html#srapply">Copyright</a>:</b> ';
  const creditLabel = "Image Credit & Copyright: Robert Eder & Friends";
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({
      json: [{ ...entry, copyright: creditPrefix + entry.copyright }],
    }),
  );
  await page.route(`${endpoint}/260929`, (route) =>
    route.fulfill({
      json: {
        ...entry,
        date: "2026-09-29",
        copyright: creditPrefix + "Robert Eder &amp; Friends",
      },
    }),
  );
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await closeSettings(page);

  const image = page.locator(".Apod .image").last();
  await expect(image).toHaveCSS("background-image", `url("${imageUrl}")`);
  await expect(page.locator(".Apod .left-info a")).toHaveText(
    "Arp 78 & Friends",
  );
  await expect(page.locator(".Apod .left-info a")).toHaveAttribute(
    "href",
    entry.permalink,
  );
  const credit = page.locator(".Apod .right-info a");
  await expect(credit).toHaveText(creditLabel);
  await expect(credit).toHaveAttribute("href", "https://example.com/");

  await openSettings(page);
  await page.locator(".ApodSettings select").selectOption("custom");
  await page.locator('.ApodSettings input[type="date"]').fill("2026-09-29");
  await expect(credit).toHaveAttribute(
    "href",
    `https://www.google.com/search?q=${encodeURIComponent(creditLabel)}`,
  );
  await closeSettings(page);
  await expect(credit).toHaveText(creditLabel);
});

test("falls back to a poster for broken videos and retains it when no poster is available", async ({
  page,
}) => {
  const brokenVideo = "https://assets.science.nasa.gov/broken.webm";
  await page.route(brokenVideo, (route) => route.fulfill({ status: 404 }));
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({ json: [entry] }),
  );
  for (const [code, hdurl] of [
    ["260929", imageUrl],
    ["260928", ""],
  ]) {
    await page.route(`${endpoint}/${code}`, (route) =>
      route.fulfill({
        json: {
          ...entry,
          hdurl,
          date: code === "260929" ? "2026-09-29" : "2026-09-28",
          title: "Video poster fallback",
          media_type: "video",
          basic_html: `<video src="${brokenVideo}"></video>`,
        },
      }),
    );
  }
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    `url("${imageUrl}")`,
  );
  await page.locator(".ApodSettings select").selectOption("custom");
  await page.locator('.ApodSettings input[type="date"]').fill("2026-09-29");
  await expect(page.locator(".Apod .left-info")).toHaveText(
    "Video poster fallback",
  );
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    `url("${imageUrl}")`,
  );
  await expect(page.locator(".Apod video")).toHaveCount(0);
  await page.locator('.ApodSettings input[type="date"]').fill("2026-09-28");
  await expect(
    page.locator('.Overlay button[title="Show errors"]'),
  ).toHaveCount(1);
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    `url("${imageUrl}")`,
  );
});

test("times out stalled API, image, and Vimeo requests without losing the current picture", async ({
  page,
}) => {
  const stalledImage = "https://assets.science.nasa.gov/stalled.jpg";
  await page.clock.install();
  await page.route("https://api.unsplash.com/**", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({ json: [entry] }),
  );
  await page.route(`${endpoint}/260925`, () => {});
  await page.route(stalledImage, () => {});
  await page.route("https://vimeo.com/api/oembed.json?**", () => {});
  await page.route(`${endpoint}/260924`, (route) =>
    route.fulfill({
      json: { ...entry, date: "2026-09-24", hdurl: stalledImage },
    }),
  );
  await page.route(`${endpoint}/260923`, (route) =>
    route.fulfill({ json: { ...archivedMedia["210613"], date: "2026-09-23" } }),
  );
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    `url("${imageUrl}")`,
  );
  await page.locator(".ApodSettings select").selectOption("custom");
  for (const [date, url] of [
    ["2026-09-25", `${endpoint}/260925`],
    ["2026-09-24", stalledImage],
    ["2026-09-23", "https://vimeo.com/api/oembed.json?**"],
  ]) {
    const requested = page.waitForRequest(url);
    await page.locator('.ApodSettings input[type="date"]').fill(date);
    await requested;
    await page.clock.fastForward(60_000);
    await expect(
      page.locator('.Overlay [title="Loading new content"]'),
    ).toHaveCount(0);
    await expect(page.locator(".Apod .image").last()).toHaveCSS(
      "background-image",
      `url("${imageUrl}")`,
    );
  }
});

test("loads a custom date and keeps its image when a later request fails", async ({
  page,
}) => {
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({ json: [entry] }),
  );
  await page.route(`${endpoint}/260929`, (route) =>
    route.fulfill({
      json: {
        ...entry,
        date: "2026-09-29",
        hdurl: "https://assets.science.nasa.gov/custom.jpg",
      },
    }),
  );
  await page.route(`${endpoint}/260928`, (route) =>
    route.fulfill({ status: 500, json: { code: 500 } }),
  );
  await page.route(`${endpoint}/260927`, (route) =>
    route.fulfill({ json: { code: 500, msg: "Internal Service Error" } }),
  );
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    `url("${imageUrl}")`,
  );
  await page.locator(".ApodSettings select").selectOption("custom");
  await page.locator('.ApodSettings input[type="date"]').fill("2026-09-29");
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    /custom\.jpg/,
  );
  for (const date of ["2026-09-28", "2026-09-27"]) {
    const failedRequest = page.waitForResponse(
      `${endpoint}/${date.replaceAll("-", "").slice(2)}`,
    );
    await page.locator('.ApodSettings input[type="date"]').fill(date);
    await failedRequest;
    await closeSettings(page);
    await page.locator('.Overlay button[title="Show errors"]').click();
    await expect(page.locator(".Modal")).toContainText("NASA APOD");
    await expect(page.locator(".Apod .image").last()).toHaveCSS(
      "background-image",
      /custom\.jpg/,
    );
    await page.locator(".Modal-container").click({ position: { x: 0, y: 0 } });
    await openSettings(page);
  }
});

test("renders direct videos and embedded-video thumbnails from NASA's HTML", async ({
  page,
}) => {
  // VP8/WebM keeps playback checks independent of system H.264 codecs.
  const videoUrl = "https://assets.science.nasa.gov/occultation.webm";
  await page.route(videoUrl, (route) =>
    route.fulfill({
      path: path.join(__dirname, "fixtures", "apod.webm"),
      contentType: "video/webm",
    }),
  );
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({
      json: [
        {
          ...entry,
          media_type: "video",
          basic_html: `<html><body><video controls><source src="${videoUrl}" type="video/webm"></video></body></html>`,
        },
      ],
    }),
  );
  await page.route(`${endpoint}/260929`, (route) =>
    route.fulfill({
      json: {
        ...entry,
        date: "2026-09-29",
        media_type: "iframe",
        hdurl: "",
        basic_html:
          '<iframe src="https://www.youtube-nocookie.com/embed/abcdefghijk"></iframe>',
      },
    }),
  );
  await page.route("https://img.youtube.com/**", (route) =>
    route.fulfill({
      path: path.join(__dirname, "fixtures", "pixel.png"),
      contentType: "image/png",
    }),
  );
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await closeSettings(page);

  await expect
    .poll(() =>
      page
        .locator(".Apod video")
        .last()
        .evaluate((element) => {
          const video = element as HTMLVideoElement;
          return (
            video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            video.videoWidth > 0 &&
            video.videoHeight > 0 &&
            !video.paused &&
            video.currentTime > 0 &&
            video.getVideoPlaybackQuality().totalVideoFrames > 0
          );
        }),
    )
    .toBe(true);
  await openSettings(page);
  await page.locator(".ApodSettings select").selectOption("custom");
  await page.locator('.ApodSettings input[type="date"]').fill("2026-09-29");
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    /img\.youtube\.com\/vi\/abcdefghijk\/hqdefault\.jpg/,
  );
});

test("resolves archived GIF, TIFF, and Vimeo media and keeps the last picture if a rendition fails", async ({
  page,
}) => {
  const gifUrl =
    "https://assets.science.nasa.gov/content/dam/science/cds/apod/apod/2019/january/UT-blink_3d_a.gif";
  const tiffUrl =
    "https://assets.science.nasa.gov/dynamicimage/assets/science/cds/apod/apod/2026/january/jupiter2026.tif?w=1920&fit=clip";
  const vimeoThumbnail = "https://i.vimeocdn.com/video/apod-storm.jpg";
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({ json: [entry] }),
  );
  for (const [code, media] of Object.entries(archivedMedia)) {
    await page.route(`${endpoint}/${code}`, (route) =>
      route.fulfill({ json: media }),
    );
  }
  await page.route("https://vimeo.com/api/oembed.json?**", (route) => {
    expect(new URL(route.request().url()).searchParams.get("url")).toBe(
      "https://vimeo.com/67995158",
    );
    return route.fulfill({ json: { thumbnail_url: vimeoThumbnail } });
  });
  await page.route(vimeoThumbnail, (route) =>
    route.fulfill({
      path: path.join(__dirname, "fixtures", "pixel.png"),
      contentType: "image/png",
    }),
  );
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await page.locator(".ApodSettings select").selectOption("custom");

  for (const [code, expectedUrl] of [
    ["190104", gifUrl],
    ["260110", tiffUrl],
    ["210613", vimeoThumbnail],
  ] as const) {
    await page
      .locator('.ApodSettings input[type="date"]')
      .fill(archivedMedia[code].date);
    await expect(page.locator(".Apod .image").last()).toHaveCSS(
      "background-image",
      `url("${expectedUrl}")`,
    );
  }

  await page.route(`${endpoint}/260110`, (route) =>
    route.fulfill({
      json: {
        ...archivedMedia["260110"],
        basic_html: archivedMedia["260110"].basic_html.replace(
          ".tif",
          "-unavailable.tif",
        ),
      },
    }),
  );
  await page.route(tiffUrl.replace(".tif", "-unavailable.tif"), (route) =>
    route.fulfill({ status: 404 }),
  );
  await page
    .locator('.ApodSettings input[type="date"]')
    .fill(archivedMedia["260110"].date);
  await expect(
    page.locator('.Overlay button[title="Show errors"]'),
  ).toHaveCount(1);
  await closeSettings(page);
  await page.locator('.Overlay button[title="Show errors"]').click();
  await expect(page.locator(".Modal")).toContainText(
    "NASA APOD image could not be loaded",
  );
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    `url("${vimeoThumbnail}")`,
  );
});

test("ignores an older date request that finishes after a newer selection", async ({
  page,
}) => {
  let releaseRequest: () => void = () => {};
  const heldRequest = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({ json: [entry] }),
  );
  await page.route(`${endpoint}/260929`, async (route) => {
    await heldRequest;
    await route.fulfill({ json: { ...entry, date: "2026-09-29" } });
  });
  await page.route(`${endpoint}/260928`, (route) =>
    route.fulfill({
      json: {
        ...entry,
        date: "2026-09-28",
        hdurl: "https://assets.science.nasa.gov/newer.jpg",
      },
    }),
  );
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await page.locator(".ApodSettings select").selectOption("custom");
  const requested = page.waitForRequest(`${endpoint}/260929`);
  await page.locator('.ApodSettings input[type="date"]').fill("2026-09-29");
  await requested;
  await page.locator('.ApodSettings input[type="date"]').fill("2026-09-28");
  const image = page.locator(".Apod .image").last();
  await expect(image).toHaveCSS("background-image", /newer\.jpg/);
  const finished = page.waitForResponse(`${endpoint}/260929`);
  releaseRequest();
  await (await finished).finished();
  await expect(
    page.locator('.Overlay [title="Loading new content"]'),
  ).toHaveCount(0);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  await closeSettings(page);
  await expect(page.locator(".Apod .image")).toHaveCount(1);
  await expect(image).toHaveCSS("background-image", /newer\.jpg/);
});

test("refreshes cached media from before fallback validation even when its date matches today", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-09-30T12:00:00"));
  await page.route(`${endpoint}**`, (route) =>
    route.fulfill({
      json: [entry],
    }),
  );
  await page.goto("/");
  await selectBackground(page, "background/apod");
  await closeSettings(page);
  await expect(page.locator(".Apod .left-info a")).toHaveText(
    "Arp 78 & Friends",
  );

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve, reject) => {
            const request = indexedDB.open("tabliss/cache", 1);
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const connection = request.result;
              const transaction = connection.transaction(
                "changes",
                "readwrite",
              );
              const cursor = transaction.objectStore("changes").openCursor();
              let updated = false;
              cursor.onsuccess = () => {
                if (!cursor.result) return;
                const value = cursor.result.value;
                if (value?.permalink) {
                  delete value.mediaVersion;
                  Object.assign(value, {
                    url: "https://apod.nasa.gov/old.jpg",
                    hdurl: "https://apod.nasa.gov/old.jpg",
                  });
                  cursor.result.update(value);
                  updated = true;
                }
                cursor.result.continue();
              };
              transaction.oncomplete = () => {
                connection.close();
                resolve(updated);
              };
              transaction.onerror = () => {
                connection.close();
                reject(transaction.error);
              };
            };
          }),
      ),
    )
    .toBe(true);
  await page.reload();
  await expect(page.locator(".Apod .image").last()).toHaveCSS(
    "background-image",
    `url("${imageUrl}")`,
  );
});
