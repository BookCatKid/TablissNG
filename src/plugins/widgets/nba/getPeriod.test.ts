import { getPeriod } from "./getPeriod";
import { Game } from "./types";

function makeGame(overrides: Partial<Game>): Game {
  return {
    id: "1",
    startTime: "2026-12-07T00:30Z",
    phase: "live",
    period: 1,
    clock: "12:00",
    detail: "",
    home: { id: "18", abbreviation: "NY", score: 0, logo: "" },
    away: { id: "27", abbreviation: "WSH", score: 0, logo: "" },
    ...overrides,
  };
}

describe("nba/getPeriod", () => {
  it("shows the start time in the chosen time zone before tip-off", () => {
    const game = makeGame({ phase: "scheduled", period: 0 });
    expect(getPeriod(game, "America/New_York")).toEqual({
      kind: "startTime",
      time: "07:30 PM",
    });
    expect(getPeriod(game, "America/Los_Angeles")).toEqual({
      kind: "startTime",
      time: "04:30 PM",
    });
  });

  it("shows the quarter and clock during regulation", () => {
    expect(getPeriod(makeGame({ period: 3, clock: "4:12" }), null)).toEqual({
      kind: "quarter",
      quarter: 3,
      clock: "4:12",
    });
  });

  it("numbers overtime periods", () => {
    expect(getPeriod(makeGame({ period: 5, clock: "2:01" }), null)).toEqual({
      kind: "overtime",
      overtime: 1,
      clock: "2:01",
    });
    expect(getPeriod(makeGame({ period: 6, clock: "0:45" }), null)).toEqual({
      kind: "overtime",
      overtime: 2,
      clock: "0:45",
    });
  });

  it("shows halftime", () => {
    expect(getPeriod(makeGame({ phase: "halftime", period: 2 }), null)).toEqual(
      { kind: "halftime" },
    );
  });

  it("shows the end of a quarter", () => {
    expect(
      getPeriod(makeGame({ phase: "endOfPeriod", period: 1 }), null),
    ).toEqual({ kind: "endOfQuarter", quarter: 1 });
  });

  it("shows the end of an overtime", () => {
    expect(
      getPeriod(makeGame({ phase: "endOfPeriod", period: 5 }), null),
    ).toEqual({ kind: "endOfOvertime", overtime: 1 });
  });

  it("shows final, even after overtime", () => {
    expect(getPeriod(makeGame({ phase: "final", period: 5 }), null)).toEqual({
      kind: "final",
    });
  });

  it("passes through the source's text for other states", () => {
    expect(
      getPeriod(makeGame({ phase: "other", detail: "Postponed" }), null),
    ).toEqual({ kind: "other", text: "Postponed" });
  });
});
