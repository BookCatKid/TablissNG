import { HOURS } from "../../../utils";
import { API } from "../../types";

export type Quote = {
  author?: string;
  quote: string;
  timestamp: number;
  hitokotoCategories?: string[];
};

type Data = {
  category: string;
  hitokotoCategories: string[];
  timeout: number;
};

type Cache = Quote;

export type Props = API<Data, Cache>;

export const defaultData: Data = {
  category: "quotable",
  hitokotoCategories: [],
  timeout: 1 * HOURS,
};
