import { MINUTES } from "../../../utils";
import { API } from "../../types";
import categories from "./categories";

type JokeAPIType = "single" | "twopart";

type BaseJokeAPIResponse = {
  error: boolean;
  category: JokeAPICategory;
  type: JokeAPIType;
  flags: {
    nsfw: boolean;
    religious: boolean;
    political: boolean;
    racist: boolean;
    sexist: boolean;
    explicit: boolean;
  };
  id: number;
  safe: boolean;
  lang: string;
  timestamp: number;
};

export interface SingleJokeAPIResponse extends BaseJokeAPIResponse {
  joke: string;
}

export interface TwoPartJokeAPIResponse extends BaseJokeAPIResponse {
  setup: string;
  delivery: string;
}

export type JokeAPIResponse =
  SingleJokeAPIResponse | TwoPartJokeAPIResponse | JokeApiErrorResponse;

export type JokeApiErrorResponse = {
  error: boolean;
  internalError: boolean;
  code: number;
  message: string;
  causedBy: string[];
  additionalInfo: string;
  timestamp: number;
};

export function isSingleJoke(
  joke: JokeAPIResponse,
): joke is SingleJokeAPIResponse {
  return !joke.error && (joke as SingleJokeAPIResponse).type === "single";
}

export function isTwoPartJoke(
  joke: JokeAPIResponse,
): joke is TwoPartJokeAPIResponse {
  return !joke.error && (joke as TwoPartJokeAPIResponse).type === "twopart";
}

export function isJokeError(
  joke: JokeAPIResponse,
): joke is JokeApiErrorResponse {
  return joke.error;
}

export type JokeAPICategory = (typeof categories)[number]["key"];
export type Data = {
  categories: JokeAPICategory[];
  timeout: number;
  keyBind?: string;
  maxPreviewLength: number;
};

export type Cache = JokeAPIResponse;

export type Props = API<Data, Cache>;

export const defaultData: Data = {
  categories: ["any"],
  timeout: 5 * MINUTES,
  keyBind: "J",
  maxPreviewLength: 150,
};

export function normalizeCategories(value: unknown): JokeAPICategory[] {
  // Older releases stored a Set, which becomes {} in JSON.
  const selected = value instanceof Set ? [...value] : value;
  if (!Array.isArray(selected)) return defaultData.categories;

  const valid = selected.filter((item): item is JokeAPICategory =>
    categories.some(({ key }) => key === item),
  );
  return valid.length && !valid.includes("any")
    ? valid
    : defaultData.categories;
}
