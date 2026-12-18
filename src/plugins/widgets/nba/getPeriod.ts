import { format } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import type { IntlShape } from "react-intl";

import { messages } from "./messages";
import { Game } from "./types";

const REGULATION_PERIODS = 4;

export function getPeriod(
  game: Game,
  timeZone: string | null,
  intl: IntlShape,
): string {
  const overtime = game.period - REGULATION_PERIODS;
  switch (game.phase) {
    case "scheduled": {
      const start = new Date(game.startTime);
      return format(timeZone ? toZonedTime(start, timeZone) : start, "hh:mm a");
    }
    case "live":
      return overtime > 0
        ? intl.formatMessage(messages.overtime, { overtime, clock: game.clock })
        : intl.formatMessage(messages.quarter, {
            quarter: game.period,
            clock: game.clock,
          });
    case "endOfPeriod":
      return overtime > 0
        ? intl.formatMessage(messages.endOfOvertime, { overtime })
        : intl.formatMessage(messages.endOfQuarter, { quarter: game.period });
    case "halftime":
      return intl.formatMessage(messages.halftime);
    case "final":
      return intl.formatMessage(messages.final);
    case "other":
      return game.detail;
  }
}
