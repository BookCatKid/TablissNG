import {
  expect,
  type Locator,
  type Page,
  type Route,
  test,
} from "@playwright/test";

import scoreboard from "../src/plugins/widgets/nba/scoreboard.fixture.json";
import {
  addWidget,
  closeSettings,
  expandWidgetSettings,
  widgetSettingsFieldset,
} from "./helpers";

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

/** Add the widget with the given teams and options ticked in its settings. */
async function addFilteredNbaWidget(
  page: Page,
  { teams = [], onlyLive = false }: { teams?: string[]; onlyLive?: boolean },
) {
  await page.goto("/");
  await addWidget(page, "widget/nba");
  await expandWidgetSettings(page, "NBA Scores");
  const settings = widgetSettingsFieldset(page, "NBA Scores");
  if (onlyLive) {
    await settings.getByLabel("Only show games in progress").check();
  }
  if (teams.length > 0) {
    await settings.getByText("Open Team Filter").click();
    for (const team of teams) await settings.getByLabel(team).check();
  }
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

  test("shows team logos by default", async ({ page }) => {
    await page.route(SCOREBOARD_API, (route) => fulfillJson(route, scoreboard));
    await addNbaWidget(page);

    const logos = game(page, "BOS - DET").locator("img.icon");
    await expect(logos).toHaveCount(2);
    await expect(logos.first()).toHaveAttribute("src", /bos\.png$/);
  });

  test("hides team logos when turned off", async ({ page }) => {
    await page.route(SCOREBOARD_API, (route) => fulfillJson(route, scoreboard));
    await page.goto("/");
    await addWidget(page, "widget/nba");
    await expandWidgetSettings(page, "NBA Scores");
    await widgetSettingsFieldset(page, "NBA Scores")
      .getByLabel("Display team logo")
      .uncheck();
    await closeSettings(page);

    await expect(page.locator(".nba-game")).toHaveCount(7);
    await expect(page.locator(".nba-game img")).toHaveCount(0);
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
  test.describe("filters", () => {
    test.beforeEach(async ({ page }) => {
      await page.route(SCOREBOARD_API, (route) =>
        fulfillJson(route, scoreboard),
      );
    });

    test("shows only the picked teams' games", async ({ page }) => {
      await addFilteredNbaWidget(page, {
        teams: ["Boston Celtics", "Los Angeles Lakers"],
      });

      await expect(page.locator(".nba-game")).toHaveCount(2);
      await expect(game(page, "BOS")).toBeVisible();
      await expect(game(page, "LAL")).toBeVisible();
    });

    test("shows only games in progress", async ({ page }) => {
      await addFilteredNbaWidget(page, { onlyLive: true });

      await expect(page.locator(".nba-game")).toHaveCount(4);
      await expect(page.locator(".nba-container")).not.toContainText("Final");
    });

    test("combines the team filter with games in progress", async ({
      page,
    }) => {
      await addFilteredNbaWidget(page, {
        teams: ["Boston Celtics", "Los Angeles Lakers"],
        onlyLive: true,
      });

      await expect(page.locator(".nba-game")).toHaveCount(1);
      await expect(game(page, "LAL")).toBeVisible();
    });

    test("says when the picked teams have no games", async ({ page }) => {
      await addFilteredNbaWidget(page, { teams: ["Atlanta Hawks"] });

      await expect(page.locator(".nba-container")).toHaveText(
        "None of your teams play today",
      );
    });

    test("says when no game is in progress", async ({ page }) => {
      await page.unroute(SCOREBOARD_API);
      await page.route(SCOREBOARD_API, (route) =>
        fulfillJson(route, {
          events: [scoreboard.events[0], scoreboard.events[5]],
        }),
      );
      await addFilteredNbaWidget(page, { onlyLive: true });

      await expect(page.locator(".nba-container")).toHaveText(
        "No games in progress",
      );
    });

    test("says when none of the picked teams is playing right now", async ({
      page,
    }) => {
      await addFilteredNbaWidget(page, {
        teams: ["Boston Celtics"],
        onlyLive: true,
      });

      await expect(page.locator(".nba-container")).toHaveText(
        "None of your teams are playing right now",
      );
    });

    test("styles the team filter hint as a hint", async ({ page }) => {
      await page.goto("/");
      await addWidget(page, "widget/nba");
      await expandWidgetSettings(page, "NBA Scores");
      const settings = widgetSettingsFieldset(page, "NBA Scores");
      await settings.getByText("Open Team Filter").click();

      const styleOf = (locator: Locator) =>
        locator.evaluate((element) => {
          const style = getComputedStyle(element);
          return { size: parseFloat(style.fontSize), color: style.color };
        });
      const hint = await styleOf(
        settings.getByText("Leave every team unchecked to show all teams"),
      );
      const team = await styleOf(
        settings.getByLabel("Boston Celtics").locator(".."),
      );

      // Smaller and in the secondary text colour, like other settings hints.
      expect(hint.size).toBeLessThan(team.size);
      expect(hint.color).not.toBe(team.color);
    });
  });
});
