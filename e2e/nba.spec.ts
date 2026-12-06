import { expect, type Page, type Route, test } from "@playwright/test";

import scoreboard from "../src/plugins/widgets/nba/scoreboard.fixture.json";
import { addWidget, closeSettings } from "./helpers";

const SCOREBOARD_API =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard*";

function fulfillJson(route: Route, body: unknown) {
  return route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

function fulfillError(route: Route) {
  return route.fulfill({ status: 500, body: "Internal Server Error" });
}

async function addNbaWidget(page: Page) {
  await page.goto("/");
  await addWidget(page, "widget/nba");
  await closeSettings(page);
}

const game = (page: Page, teams: string) =>
  page.locator(".nba-game", { hasText: teams });

test.describe("NBA Scores widget", () => {
  test("renders today's games from ESPN", async ({ page }) => {
    await page.route(SCOREBOARD_API, (route) => fulfillJson(route, scoreboard));
    await addNbaWidget(page);

    await expect(page.locator(".nba-game")).toHaveCount(7);

    const final = game(page, "BOS - DET");
    await expect(final).toContainText("Final");
    await expect(final.locator(".score")).toContainText("117");
    await expect(final.locator(".score")).toContainText("103");

    await expect(game(page, "OKC - LAL")).toContainText("3Q 4:12");
    await expect(game(page, "DEN - SAC")).toContainText("OT 2:01");
    await expect(game(page, "CLE - ORL")).toContainText("Halftime");
    await expect(game(page, "MIN - LAC")).toContainText("End of 1Q");

    const postponed = game(page, "HOU - PHX");
    await expect(postponed).toContainText("Postponed");
    await expect(postponed.locator(".score")).toBeEmpty();

    await expect(game(page, "NY - WSH").locator(".period")).toHaveText(
      /\d\d:\d\d (AM|PM)/,
    );
  });

  test("says when scores could not load", async ({ page }) => {
    await page.route(SCOREBOARD_API, fulfillError);
    await addNbaWidget(page);

    const widget = page.locator(".nba-container");
    await expect(widget).toHaveText("Couldn't load NBA scores");
    await expect(widget).not.toContainText("No games today");
  });

  test("says when there are no games", async ({ page }) => {
    await page.route(SCOREBOARD_API, (route) =>
      fulfillJson(route, { events: [] }),
    );
    await addNbaWidget(page);

    await expect(page.locator(".nba-container")).toHaveText("No games today");
  });

  test("does not claim there are no games when a refresh fails", async ({
    page,
  }) => {
    await page.clock.install();
    let failing = false;
    await page.route(SCOREBOARD_API, (route) =>
      failing ? fulfillError(route) : fulfillJson(route, { events: [] }),
    );
    await addNbaWidget(page);
    await expect(page.locator(".nba-container")).toHaveText("No games today");

    failing = true;
    await page.clock.fastForward(60_001);
    await expect(page.locator(".nba-container")).toHaveText(
      "Couldn't load NBA scores",
    );
  });

  test("retries a minute after a failure", async ({ page }) => {
    await page.clock.install();
    let failing = true;
    await page.route(SCOREBOARD_API, (route) =>
      failing ? fulfillError(route) : fulfillJson(route, scoreboard),
    );
    await addNbaWidget(page);

    await expect(page.locator(".nba-container")).toHaveText(
      "Couldn't load NBA scores",
    );

    failing = false;
    await page.clock.fastForward(60_001);
    await expect(page.locator(".nba-game")).toHaveCount(7);
  });
});
