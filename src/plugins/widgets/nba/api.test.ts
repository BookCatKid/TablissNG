import fixture from "../../../../e2e/fixtures/nba-scoreboard.json";
import { MINUTES, SECONDS } from "../../../utils";
import { getExpiry, parseScoreboard } from "./api";

describe("nba/api parseScoreboard", () => {
  const games = parseScoreboard(fixture);
  const byId = (id: string) => games.find((game) => game.id === id)!;

  it("keeps every event in order", () => {
    expect(games.map((game) => game.id)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
    ]);
  });

  it("maps a finished game", () => {
    expect(byId("6")).toEqual({
      id: "6",
      startTime: "2026-12-06T00:00Z",
      phase: "final",
      period: 4,
      clock: "0.0",
      detail: "Final",
      home: {
        id: "2",
        abbreviation: "BOS",
        score: 117,
        logo: "https://a.espncdn.com/i/teamlogos/nba/500/scoreboard/bos.png",
      },
      away: {
        id: "8",
        abbreviation: "DET",
        score: 103,
        logo: "https://a.espncdn.com/i/teamlogos/nba/500/scoreboard/det.png",
      },
    });
  });

  it("maps ESPN states to phases", () => {
    expect(games.map((game) => game.phase)).toEqual([
      "scheduled",
      "live",
      "halftime",
      "endOfPeriod",
      "live",
      "final",
      "other",
    ]);
  });

  it("keeps ESPN's text for unfinished post-game states", () => {
    expect(byId("7").detail).toBe("Postponed");
  });

  const oneTeamOnly = () => {
    const competition = fixture.events[0].competitions[0];
    return {
      id: "x",
      date: "2026-12-06T00:00Z",
      competitions: [
        {
          status: competition.status,
          competitors: [competition.competitors[0]],
        },
      ],
    };
  };

  it("skips an event without both a home and an away team", () => {
    const games = parseScoreboard({
      events: [oneTeamOnly(), fixture.events[5]],
    });
    expect(games.map((game) => game.id)).toEqual(["6"]);
  });

  it("throws when no event can be read, instead of reporting no games", () => {
    expect(() => parseScoreboard({ events: [oneTeamOnly()] })).toThrow();
  });

  it("keeps an empty day empty", () => {
    expect(parseScoreboard({ events: [] })).toEqual([]);
  });

  it("skips malformed games without inventing IDs, periods or scores", () => {
    const valid = fixture.events[1];
    const missingPeriod = structuredClone(valid);
    const badScore = structuredClone(valid);
    missingPeriod.competitions[0].status.period = 0;
    badScore.competitions[0].competitors[0].score = "";
    const games = parseScoreboard({
      events: [{ ...valid, id: undefined }, missingPeriod, badScore, valid],
    });
    expect(games.map((game) => game.id)).toEqual(["2"]);
  });

  it("keeps a real zero score and allows missing logos", () => {
    const event = structuredClone(fixture.events[1]);
    const home = event.competitions[0].competitors[0];
    home.score = "0";
    Reflect.deleteProperty(home.team, "logo");
    const [game] = parseScoreboard({ events: [event] });
    expect(game.home.score).toBe(0);
    expect(game.home.logo).toBeUndefined();
  });

  it("throws when the response has no events array", () => {
    expect(() => parseScoreboard({})).toThrow();
    expect(() => parseScoreboard(null)).toThrow();
  });
});

describe("nba/api getExpiry", () => {
  it("fetches immediately with no cache and no failure", () => {
    expect(getExpiry(undefined, null, false)).toBe(0);
  });

  it("refreshes a minute after the last fetch", () => {
    expect(getExpiry({ timestamp: 1000, games: [] }, null, false)).toBe(
      1000 + MINUTES,
    );
  });

  it("refreshes 15 seconds after the last fetch while a game is in progress", () => {
    expect(getExpiry({ timestamp: 1000, games: [] }, null, true)).toBe(
      1000 + 15 * SECONDS,
    );
  });

  it("retries a minute after a failure, even with no cache", () => {
    expect(getExpiry(undefined, 5000, false)).toBe(5000 + MINUTES);
  });

  it("uses whichever happened last", () => {
    expect(getExpiry({ timestamp: 1000, games: [] }, 5000, false)).toBe(
      5000 + MINUTES,
    );
  });

  it("waits a minute after a failure even while a game is in progress", () => {
    expect(getExpiry({ timestamp: 1000, games: [] }, 5000, true)).toBe(
      5000 + MINUTES,
    );
  });
});
