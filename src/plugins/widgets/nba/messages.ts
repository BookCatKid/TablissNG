import { defineMessages } from "react-intl";

export const messages = defineMessages({
  noGames: {
    id: "plugins.nba.noGames",
    defaultMessage: "No games today",
    description: "Shown by the NBA Scores widget when no games are scheduled",
  },
  loadFailed: {
    id: "plugins.nba.loadFailed",
    defaultMessage: "Couldn't load NBA scores",
    description: "Shown by the NBA Scores widget when the scores fail to load",
  },
  quarter: {
    id: "plugins.nba.quarter",
    defaultMessage:
      "{quarter, select, 1 {1Q} 2 {2Q} 3 {3Q} 4 {4Q} other {}} {clock}",
    description:
      "Status of a game in progress: the quarter (1Q = first quarter) and the game clock, e.g. 3Q 4:12",
  },
  overtime: {
    id: "plugins.nba.overtime",
    defaultMessage:
      "{overtime, select, 1 {OT} 2 {2OT} 3 {3OT} 4 {4OT} other {OT}} {clock}",
    description:
      "Status of a game in overtime: OT for the first overtime, 2OT for the second, and so on, followed by the game clock",
  },
  endOfQuarter: {
    id: "plugins.nba.endOfQuarter",
    defaultMessage:
      "End of {quarter, select, 1 {1Q} 2 {2Q} 3 {3Q} 4 {4Q} other {quarter}}",
    description:
      "Status of a game between quarters (1Q = first quarter), e.g. End of 1Q",
  },
  endOfOvertime: {
    id: "plugins.nba.endOfOvertime",
    defaultMessage:
      "End of {overtime, select, 1 {OT} 2 {2OT} 3 {3OT} 4 {4OT} other {OT}}",
    description:
      "Status of a game at the end of an overtime period, e.g. End of OT or End of 2OT",
  },
  halftime: {
    id: "plugins.nba.halftime",
    defaultMessage: "Halftime",
    description: "Status of a game at halftime",
  },
  final: {
    id: "plugins.nba.final",
    defaultMessage: "Final",
    description: "Status of a finished game",
  },
});
