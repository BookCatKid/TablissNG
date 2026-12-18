import { API } from "../../types";

export type Data = {
  /** An empty selection shows all teams. */
  teams: string[];
  displayLogo: boolean;
  onlyLive: boolean;
};

export type GamePhase =
  "scheduled" | "live" | "halftime" | "endOfPeriod" | "final" | "other";

export type Team = {
  id: string;
  abbreviation: string;
  score?: number;
  logo?: string;
};

export type Game = {
  id: string;
  startTime: string;
  phase: GamePhase;
  /** 0 before tip-off, 1–4 for regulation, 5+ for overtime. */
  period: number;
  clock: string;
  detail: string;
  home: Team;
  away: Team;
};

export type Cache = {
  timestamp: number;
  games: Game[];
};

export type Props = API<Data, Cache>;

export const defaultData: Data = {
  teams: [],
  displayLogo: true,
  onlyLive: false,
};
