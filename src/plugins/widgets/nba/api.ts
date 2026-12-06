// Scores come from ESPN's public (undocumented) scoreboard API. It needs no
// key and allows cross-origin requests. Everything ESPN-specific lives in this
// file, so switching sources later only means changing it.

import { MINUTES } from "../../../utils";
import { API } from "../../types";
import { Cache, CACHE_VERSION, Game, GamePhase, Team } from "./types";

export const SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

const EXPIRE_IN = 1 * MINUTES;

type EspnCompetitor = {
  homeAway?: string;
  score?: string | number;
  team?: { abbreviation?: string; logo?: string };
};

type EspnStatus = {
  displayClock?: string;
  period?: number;
  type?: {
    name?: string;
    state?: string;
    completed?: boolean;
    shortDetail?: string;
  };
};

type EspnEvent = {
  id?: string;
  date?: string;
  competitions?: { status?: EspnStatus; competitors?: EspnCompetitor[] }[];
};

function getPhase(status: EspnStatus | undefined): GamePhase {
  const type = status?.type;
  switch (type?.state) {
    case "pre":
      return "scheduled";
    case "in":
      if (type.name === "STATUS_HALFTIME") return "halftime";
      if (type.name === "STATUS_END_PERIOD") return "endOfPeriod";
      return "live";
    case "post":
      return type.completed ? "final" : "other";
    default:
      return "other";
  }
}

function toTeam(competitor: EspnCompetitor): Team {
  return {
    abbreviation: competitor.team?.abbreviation ?? "",
    score: Number(competitor.score) || 0,
    logo: competitor.team?.logo ?? "",
  };
}

function toGame(event: EspnEvent): Game | null {
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors ?? [];
  const home = competitors.find((c) => c.homeAway === "home");
  const away = competitors.find((c) => c.homeAway === "away");
  if (!home || !away) return null;

  const status = competition?.status;
  return {
    id: String(event.id ?? ""),
    startTime: event.date ?? "",
    phase: getPhase(status),
    period: status?.period ?? 0,
    clock: status?.displayClock ?? "",
    detail: status?.type?.shortDetail ?? "",
    home: toTeam(home),
    away: toTeam(away),
  };
}

/** Map an ESPN scoreboard response to games. Throws if it is not one. */
export function parseScoreboard(json: unknown): Game[] {
  const events = (json as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) {
    throw new Error("Unexpected ESPN scoreboard response");
  }
  return (events as EspnEvent[])
    .map(toGame)
    .filter((game): game is Game => game !== null);
}

export async function getCurrentGames(loader: API["loader"]): Promise<Cache> {
  loader.push();
  try {
    const res = await fetch(SCOREBOARD_URL);
    if (!res.ok) {
      throw new Error(`ESPN scoreboard request failed: ${res.status}`);
    }
    const games = parseScoreboard(await res.json());
    return { version: CACHE_VERSION, timestamp: Date.now(), games };
  } finally {
    loader.pop();
  }
}

/** The stored cache, unless it is missing or from an older widget version. */
export function readCache(cache: unknown): Cache | undefined {
  if (
    typeof cache === "object" &&
    cache !== null &&
    (cache as Cache).version === CACHE_VERSION &&
    Array.isArray((cache as Cache).games)
  ) {
    return cache as Cache;
  }
  return undefined;
}

/** When to fetch next: now, or a minute after the last fetch or failure. */
export function getExpiry(
  cache: Cache | undefined,
  failedAt: number | null,
): number {
  if (!cache && failedAt === null) return 0;
  return Math.max(cache?.timestamp ?? 0, failedAt ?? 0) + EXPIRE_IN;
}
