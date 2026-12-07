import { API } from "../../types";

export type Data = {
  /** ESPN ids of the teams to show; empty shows every team. */
  teams: string[];
  displayLogo: boolean;
  /** Show only games in progress. */
  onlyLive: boolean;
};

export type GamePhase =
  "scheduled" | "live" | "halftime" | "endOfPeriod" | "final" | "other";

export type Team = {
  /** ESPN team id, e.g. "2" for Boston; "" if unknown. */
  id: string;
  abbreviation: string;
  score: number;
  logo: string;
};

export type Game = {
  id: string;
  /** ISO 8601 UTC start time, e.g. "2026-12-07T00:30Z". */
  startTime: string;
  phase: GamePhase;
  /** 0 before tip-off; 1-4 are quarters, 5 is OT, 6 is 2OT, and so on. */
  period: number;
  /** Game clock as shown by the source, e.g. "4:12". */
  clock: string;
  /** The source's own short status text; shown only for phase "other". */
  detail: string;
  home: Team;
  away: Team;
};

export const CACHE_VERSION = 3;

export type Cache = {
  version: typeof CACHE_VERSION;
  timestamp: number;
  games: Game[];
};

export type Props = API<Data, Cache>;

export const defaultData: Data = {
  teams: [],
  displayLogo: false,
  onlyLive: false,
};
