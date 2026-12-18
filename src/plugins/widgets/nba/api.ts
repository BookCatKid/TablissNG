import { MINUTES, SECONDS } from "../../../utils";
import { API } from "../../types";
import { Cache, CACHE_VERSION, Game, GamePhase, Team } from "./types";

// ESPN’s scoreboard API is undocumented.
export const SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

const EXPIRE_IN = 1 * MINUTES;
const LIVE_EXPIRE_IN = 15 * SECONDS;
const TIMEOUT = 10 * SECONDS;

type EspnCompetitor = {
  homeAway?: string;
  score?: string | number;
  team?: { id?: unknown; abbreviation?: string; logo?: string };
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

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toTeam(competitor: EspnCompetitor): Team {
  const id = competitor.team?.id;
  return {
    id: typeof id === "number" ? String(id) : text(id),
    abbreviation: text(competitor.team?.abbreviation),
    score: Number(competitor.score) || 0,
    logo: text(competitor.team?.logo),
  };
}

function toGame(event: EspnEvent | null): Game | null {
  const competition = event?.competitions?.[0];
  const competitors = Array.isArray(competition?.competitors)
    ? competition.competitors
    : [];
  const home = competitors.find((c) => c?.homeAway === "home");
  const away = competitors.find((c) => c?.homeAway === "away");
  if (!event || !home || !away) return null;

  const status = competition?.status;
  const startTime = text(event.date);
  const phase = getPhase(status);
  return {
    id: String(event.id ?? ""),
    startTime,
    phase:
      phase === "scheduled" && Number.isNaN(Date.parse(startTime))
        ? "other"
        : phase,
    period: typeof status?.period === "number" ? status.period : 0,
    clock: text(status?.displayClock),
    detail: text(status?.type?.shortDetail),
    home: toTeam(home),
    away: toTeam(away),
  };
}

export function parseScoreboard(json: unknown): Game[] {
  const events = (json as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) {
    throw new Error("Unexpected ESPN scoreboard response");
  }
  const games = (events as EspnEvent[])
    .map(toGame)
    .filter((game): game is Game => game !== null);
  // A schema change could make every event unreadable on a busy day.
  if (events.length > 0 && games.length === 0) {
    throw new Error("Unreadable ESPN scoreboard events");
  }
  return games;
}

export async function getCurrentGames(loader: API["loader"]): Promise<Cache> {
  loader.push();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(SCOREBOARD_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`ESPN scoreboard request failed: ${res.status}`);
    }
    const games = parseScoreboard(await res.json());
    return { version: CACHE_VERSION, timestamp: Date.now(), games };
  } finally {
    clearTimeout(timeout);
    loader.pop();
  }
}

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

export function getExpiry(
  cache: Cache | undefined,
  failedAt: number | null,
  live: boolean,
): number {
  if (!cache && failedAt === null) return 0;
  const fetchedAt = cache?.timestamp ?? 0;
  if (failedAt !== null && failedAt >= fetchedAt) return failedAt + EXPIRE_IN;
  return fetchedAt + (live ? LIVE_EXPIRE_IN : EXPIRE_IN);
}
