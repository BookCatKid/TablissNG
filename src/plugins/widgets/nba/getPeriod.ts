import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";

import { Game } from "./types";

const REGULATION_PERIODS = 4;

export type PeriodLabel =
  | { kind: "startTime"; time: string }
  | { kind: "quarter"; quarter: number; clock: string }
  | { kind: "overtime"; overtime: number; clock: string }
  | { kind: "endOfQuarter"; quarter: number }
  | { kind: "endOfOvertime"; overtime: number }
  | { kind: "halftime" }
  | { kind: "final" }
  | { kind: "other"; text: string };

export function getPeriod(game: Game, timeZone: string | null): PeriodLabel {
  const overtime = game.period - REGULATION_PERIODS;

  switch (game.phase) {
    case "scheduled": {
      const start = new Date(game.startTime);
      const time = format(
        timeZone ? toZonedTime(start, timeZone) : start,
        "hh:mm a",
      );
      return { kind: "startTime", time };
    }
    case "live":
      return overtime > 0
        ? { kind: "overtime", overtime, clock: game.clock }
        : { kind: "quarter", quarter: game.period, clock: game.clock };
    case "endOfPeriod":
      return overtime > 0
        ? { kind: "endOfOvertime", overtime }
        : { kind: "endOfQuarter", quarter: game.period };
    case "halftime":
      return { kind: "halftime" };
    case "final":
      return { kind: "final" };
    case "other":
      return { kind: "other", text: game.detail };
  }
}
