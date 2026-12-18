import { createIntl } from "react-intl";

import { getPeriod } from "./getPeriod";
import { Game } from "./types";

const intl = createIntl({ locale: "en" });

function makeGame(overrides: Partial<Game>): Game {
  return {
    id: "1",
    startTime: "2026-12-07T00:30Z",
    phase: "live",
    period: 1,
    clock: "12:00",
    detail: "",
    home: { id: "18", abbreviation: "NY", score: 0 },
    away: { id: "27", abbreviation: "WSH", score: 0 },
    ...overrides,
  };
}

describe("nba/getPeriod", () => {
  it("shows the start time in the chosen time zone before tip-off", () => {
    const game = makeGame({ phase: "scheduled", period: 0 });
    expect(getPeriod(game, "America/New_York", intl)).toBe("07:30 PM");
    expect(getPeriod(game, "America/Los_Angeles", intl)).toBe("04:30 PM");
  });

  it("shows the quarter and clock during regulation", () => {
    expect(getPeriod(makeGame({ period: 3, clock: "4:12" }), null, intl)).toBe(
      "3Q 4:12",
    );
  });

  it("numbers overtime periods", () => {
    expect(getPeriod(makeGame({ period: 5, clock: "2:01" }), null, intl)).toBe(
      "OT 2:01",
    );
    expect(getPeriod(makeGame({ period: 6, clock: "0:45" }), null, intl)).toBe(
      "2OT 0:45",
    );
    expect(getPeriod(makeGame({ period: 9 }), null, intl)).toBe("5OT 12:00");
  });

  it("shows halftime", () => {
    expect(
      getPeriod(makeGame({ phase: "halftime", period: 2 }), null, intl),
    ).toBe("Halftime");
  });

  it("shows the end of a quarter", () => {
    expect(
      getPeriod(makeGame({ phase: "endOfPeriod", period: 1 }), null, intl),
    ).toBe("End of 1Q");
  });

  it("shows the end of an overtime", () => {
    expect(
      getPeriod(makeGame({ phase: "endOfPeriod", period: 5 }), null, intl),
    ).toBe("End of OT");
    expect(
      getPeriod(makeGame({ phase: "endOfPeriod", period: 9 }), null, intl),
    ).toBe("End of 5OT");
  });

  it("shows final, even after overtime", () => {
    expect(getPeriod(makeGame({ phase: "final", period: 5 }), null, intl)).toBe(
      "Final",
    );
  });

  it("passes through the source's text for other states", () => {
    expect(
      getPeriod(makeGame({ phase: "other", detail: "Postponed" }), null, intl),
    ).toBe("Postponed");
  });
});
