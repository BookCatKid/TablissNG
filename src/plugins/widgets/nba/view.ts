// What the widget shows: the games that pass the user's filters, or the one
// line that explains why there are none.

import { Cache, Game, GamePhase } from "./types";

/** The widget's filter settings. Settings saved before filters existed may lack them. */
export type GameFilter = { teams?: string[]; onlyLive?: boolean };

export type EmptyMessage =
  "loadFailed" | "noGames" | "noTeamGames" | "noLiveGames" | "noLiveTeamGames";

export type View =
  | { kind: "loading" }
  | { kind: "games"; games: Game[] }
  | { kind: "empty"; message: EmptyMessage };

const IN_PROGRESS: GamePhase[] = ["live", "halftime", "endOfPeriod"];

export function isInProgress(game: Game): boolean {
  return IN_PROGRESS.includes(game.phase);
}

/** Games involving a picked team (any team if none is picked), optionally only those in progress. */
export function filterGames(games: Game[], filter: GameFilter): Game[] {
  const teams = filter.teams ?? [];
  return games.filter(
    (game) =>
      (teams.length === 0 ||
        teams.includes(game.home.id) ||
        teams.includes(game.away.id)) &&
      (!filter.onlyLive || isInProgress(game)),
  );
}

/**
 * Decide what to show. An empty line is only ever shown for a confirmed
 * list: after a failed refresh the cached games may be from another time.
 */
export function getView(
  cache: Cache | undefined,
  filter: GameFilter,
  failed: boolean,
): View {
  if (!cache) {
    return failed
      ? { kind: "empty", message: "loadFailed" }
      : { kind: "loading" };
  }
  const games = filterGames(cache.games, filter);
  if (games.length > 0) return { kind: "games", games };
  if (failed) return { kind: "empty", message: "loadFailed" };
  if (cache.games.length === 0) return { kind: "empty", message: "noGames" };

  const byTeam = (filter.teams ?? []).length > 0;
  if (byTeam && filter.onlyLive) {
    return { kind: "empty", message: "noLiveTeamGames" };
  }
  return { kind: "empty", message: byTeam ? "noTeamGames" : "noLiveGames" };
}
