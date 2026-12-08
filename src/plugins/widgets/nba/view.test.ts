import { parseScoreboard } from "./api";
import fixture from "../../../../e2e/fixtures/nba-scoreboard.json";
import { Cache, CACHE_VERSION, Game } from "./types";
import { filterGames, getView } from "./view";

const games = parseScoreboard(fixture);
const ids = (list: Game[]) => list.map((game) => game.id);
const cacheOf = (list: Game[]): Cache => ({
  version: CACHE_VERSION,
  timestamp: 1,
  games: list,
});

describe("nba/view filterGames", () => {
  it("shows every game with no filter", () => {
    expect(filterGames(games, { teams: [], onlyLive: false })).toHaveLength(7);
  });

  it("treats missing filter settings as no filter", () => {
    expect(filterGames(games, {})).toHaveLength(7);
  });

  it("keeps a game when either team is picked", () => {
    // Boston plays at home in game 6; the Lakers play away in game 2.
    expect(ids(filterGames(games, { teams: ["2", "13"] }))).toEqual(["2", "6"]);
  });

  it("keeps only games in progress", () => {
    // Live, halftime, end of a quarter, and live in overtime.
    expect(ids(filterGames(games, { onlyLive: true }))).toEqual([
      "2",
      "3",
      "4",
      "5",
    ]);
  });

  it("combines both filters", () => {
    expect(
      ids(filterGames(games, { teams: ["2", "13"], onlyLive: true })),
    ).toEqual(["2"]);
  });
});

describe("nba/view getView", () => {
  it("shows nothing while the first load is running", () => {
    expect(getView(undefined, {}, false)).toEqual({ kind: "loading" });
  });

  it("says the first load failed", () => {
    expect(getView(undefined, {}, true)).toEqual({
      kind: "empty",
      message: "loadFailed",
    });
  });

  it("shows the games that pass the filters", () => {
    const view = getView(cacheOf(games), { teams: ["2"] }, false);
    expect(view.kind === "games" && ids(view.games)).toEqual(["6"]);
  });

  it("keeps showing cached games after a failed refresh", () => {
    const view = getView(cacheOf(games), {}, true);
    expect(view.kind === "games" && view.games).toHaveLength(7);
  });

  it("says no games today even with filters on", () => {
    expect(
      getView(cacheOf([]), { teams: ["2"], onlyLive: true }, false),
    ).toEqual({ kind: "empty", message: "noGames" });
  });

  it("says when the picked teams have no games", () => {
    // Atlanta does not play in the fixture.
    expect(getView(cacheOf(games), { teams: ["1"] }, false)).toEqual({
      kind: "empty",
      message: "noTeamGames",
    });
  });

  it("says when no game is in progress", () => {
    const notLive = parseScoreboard({
      events: [fixture.events[0], fixture.events[5]],
    });
    expect(getView(cacheOf(notLive), { onlyLive: true }, false)).toEqual({
      kind: "empty",
      message: "noLiveGames",
    });
  });

  it("says when none of the picked teams is playing right now", () => {
    // Boston's game is final.
    expect(
      getView(cacheOf(games), { teams: ["2"], onlyLive: true }, false),
    ).toEqual({ kind: "empty", message: "noLiveTeamGames" });
  });

  it("reports a failed load rather than an empty filtered list", () => {
    expect(getView(cacheOf(games), { teams: ["1"] }, true)).toEqual({
      kind: "empty",
      message: "loadFailed",
    });
  });
});
