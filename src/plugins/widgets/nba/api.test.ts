import fixture from "../../../../e2e/fixtures/nba-scoreboard.json";
import { MINUTES, SECONDS } from "../../../utils";
import { getExpiry, parseScoreboard, readCache } from "./api";
import { CACHE_VERSION } from "./types";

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

  it("falls back to ESPN's text when a scheduled game has no usable start time", () => {
    for (const date of [undefined, "not a date"]) {
      const [game] = parseScoreboard({
        events: [{ ...fixture.events[0], date }],
      });
      expect(game.phase).toBe("other");
      expect(game.detail).toBe("12/6 - 7:30 PM EST");
    }
  });

  it("ignores fields of the wrong type", () => {
    const base = fixture.events[5];
    const competition = base.competitions[0];
    const odd = {
      ...base,
      competitions: [
        {
          status: {
            ...competition.status,
            displayClock: 5,
            period: "3",
            type: { ...competition.status.type, shortDetail: {} },
          },
          competitors: competition.competitors.map((competitor) => ({
            ...competitor,
            team: { id: { value: 2 }, abbreviation: { name: "BOS" }, logo: 42 },
          })),
        },
      ],
    };
    const [game] = parseScoreboard({ events: [odd] });
    expect(game.clock).toBe("");
    expect(game.detail).toBe("");
    expect(game.period).toBe(0);
    expect(game.home).toEqual({
      id: "",
      abbreviation: "",
      score: 117,
      logo: "",
    });
    expect(game.away).toEqual({
      id: "",
      abbreviation: "",
      score: 103,
      logo: "",
    });
  });

  it("reads a numeric team id as text", () => {
    const event = structuredClone(fixture.events[5]);
    (event.competitions[0].competitors[0].team as { id: unknown }).id = 2;
    expect(parseScoreboard({ events: [event] })[0].home.id).toBe("2");
  });

  it("uses an empty logo when ESPN omits it", () => {
    const event = structuredClone(fixture.events[5]);
    delete (event.competitions[0].competitors[0].team as { logo?: string })
      .logo;
    expect(parseScoreboard({ events: [event] })[0].home.logo).toBe("");
  });

  it("throws when the response has no events array", () => {
    expect(() => parseScoreboard({})).toThrow();
    expect(() => parseScoreboard(null)).toThrow();
  });
});

describe("nba/api readCache", () => {
  it("accepts a current cache", () => {
    const cache = { version: CACHE_VERSION, timestamp: 1, games: [] };
    expect(readCache(cache)).toEqual(cache);
  });

  it("ignores the pre-2025 cache shape", () => {
    expect(
      readCache({
        timestamp: 1,
        games: [{ gameId: "1", hTeam: { triCode: "BOS" } }],
      }),
    ).toBeUndefined();
  });

  it("ignores a cache from before team IDs", () => {
    expect(readCache({ version: 2, timestamp: 1, games: [] })).toBeUndefined();
  });

  it("ignores undefined", () => {
    expect(readCache(undefined)).toBeUndefined();
  });
});

describe("nba/api getExpiry", () => {
  it("fetches immediately with no cache and no failure", () => {
    expect(getExpiry(undefined, null, false)).toBe(0);
  });

  it("refreshes a minute after the last fetch", () => {
    expect(
      getExpiry(
        { version: CACHE_VERSION, timestamp: 1000, games: [] },
        null,
        false,
      ),
    ).toBe(1000 + MINUTES);
  });

  it("refreshes 15 seconds after the last fetch while a game is in progress", () => {
    expect(
      getExpiry(
        { version: CACHE_VERSION, timestamp: 1000, games: [] },
        null,
        true,
      ),
    ).toBe(1000 + 15 * SECONDS);
  });

  it("retries a minute after a failure, even with no cache", () => {
    expect(getExpiry(undefined, 5000, false)).toBe(5000 + MINUTES);
  });

  it("uses whichever happened last", () => {
    expect(
      getExpiry(
        { version: CACHE_VERSION, timestamp: 1000, games: [] },
        5000,
        false,
      ),
    ).toBe(5000 + MINUTES);
  });

  it("waits a minute after a failure even while a game is in progress", () => {
    expect(
      getExpiry(
        { version: CACHE_VERSION, timestamp: 1000, games: [] },
        5000,
        true,
      ),
    ).toBe(5000 + MINUTES);
  });
});
