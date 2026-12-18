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
  onlyLive: {
    id: "plugins.nba.onlyLive",
    defaultMessage: "Only show games in progress",
    description:
      "NBA Scores setting: hide games that have not started or are over",
  },
  teamFilter: {
    id: "plugins.nba.teamFilter",
    defaultMessage: "Team Filter",
    description:
      "NBA Scores settings section listing the teams to show; appears after 'Open' or 'Close' as a link",
  },
  teamFilterHint: {
    id: "plugins.nba.teamFilterHint",
    defaultMessage: "Leave every team unchecked to show all teams",
    description: "Hint above the NBA Scores team checklist",
  },
  noTeamGames: {
    id: "plugins.nba.noTeamGames",
    defaultMessage: "None of your teams play today",
    description:
      "Shown by the NBA Scores widget when there are games today, but none involve the teams picked in its settings",
  },
  noLiveGames: {
    id: "plugins.nba.noLiveGames",
    defaultMessage: "No games in progress",
    description:
      "Shown by the NBA Scores widget, set to show only games in progress, when no game is being played right now",
  },
  noLiveTeamGames: {
    id: "plugins.nba.noLiveTeamGames",
    defaultMessage: "None of your teams are playing right now",
    description:
      "Shown by the NBA Scores widget, set to show only games in progress of the picked teams, when none of those teams is playing right now",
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
    // eslint-disable-next-line formatjs/prefer-full-sentence -- NBA notation joins the number and OT (2OT).
    defaultMessage: "{overtime, select, 1 {OT} other {{overtime}OT}} {clock}",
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
    // eslint-disable-next-line formatjs/prefer-full-sentence -- NBA notation joins the number and OT (2OT).
    defaultMessage: "End of {overtime, select, 1 {OT} other {{overtime}OT}}",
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
