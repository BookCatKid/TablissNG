import { Cache, Game, GamePhase, Team } from "./types";

// ESPN’s scoreboard API is undocumented.
export const SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

type EspnCompetitor = {
  homeAway: "home" | "away";
  score?: string | number;
  team: { id: string | number; abbreviation: string; logo?: string };
};

type EspnStatus = {
  displayClock: string;
  period: number;
  type: {
    name: string;
    state: string;
    completed: boolean;
    shortDetail: string;
  };
};

type EspnEvent = {
  id: string;
  date: string;
  competitions: { status: EspnStatus; competitors: EspnCompetitor[] }[];
};

function getPhase({ type }: EspnStatus): GamePhase {
  switch (type.state) {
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

function toTeam(competitor: EspnCompetitor | undefined): Team | null {
  if (!competitor?.team) return null;
  const { id, abbreviation, logo } = competitor.team;
  if (!id || (typeof id !== "string" && typeof id !== "number")) return null;
  if (typeof abbreviation !== "string" || !abbreviation) return null;

  const raw = competitor.score;
  const score =
    typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
  if (
    score != null &&
    (typeof score !== "number" || !Number.isSafeInteger(score) || score < 0)
  )
    return null;
  return { id: String(id), abbreviation, logo, score };
}

function toGame(event: EspnEvent): Game | null {
  const competition = event?.competitions?.[0];
  if (!competition || typeof event.id !== "string" || !event.id) return null;
  const { status, competitors } = competition;
  if (!status?.type || !Array.isArray(competitors)) return null;

  const home = toTeam(competitors.find((c) => c?.homeAway === "home"));
  const away = toTeam(competitors.find((c) => c?.homeAway === "away"));
  if (!home || !away) return null;

  const phase = getPhase(status);
  const { period, displayClock: clock } = status;
  const detail = status.type.shortDetail;
  if (phase === "scheduled" && !Number.isFinite(Date.parse(event.date)))
    return null;
  if (phase === "other" && typeof detail !== "string") return null;
  if (phase === "live" && typeof clock !== "string") return null;
  if (phase !== "scheduled" && phase !== "other") {
    if (!Number.isInteger(period) || period < 1) return null;
    if (home.score == null || away.score == null) return null;
  }

  return {
    id: event.id,
    startTime: event.date,
    phase,
    period,
    clock,
    detail,
    home,
    away,
  };
}

export function parseScoreboard(json: unknown): Game[] {
  const events = (json as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) {
    throw new Error("Unexpected ESPN scoreboard response");
  }
  const games = events.map(toGame).filter((game) => game !== null);
  // A schema change could make every event unreadable on a busy day.
  if (events.length > 0 && games.length === 0) {
    throw new Error("Unreadable ESPN scoreboard events");
  }
  return games;
}

export async function getCurrentGames(signal: AbortSignal): Promise<Cache> {
  const res = await fetch(SCOREBOARD_URL, { signal });
  if (!res.ok) throw new Error(`ESPN scoreboard request failed: ${res.status}`);
  const games = parseScoreboard(JSON.parse(await res.text()));
  return { timestamp: Date.now(), games };
}
