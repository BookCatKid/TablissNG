import { HOURS } from "../../../utils";
import { API } from "../../types";

export type Quote = {
  author?: string;
  quote: string;
  timestamp: number;
};

type Data = {
  category: string;
  timeout: number;
  maxWidth: number;
};

type Cache = Quote;

export type Props = API<Data, Cache>;

export const defaultData: Data = {
  category: "quotable",
  timeout: 1 * HOURS,
  maxWidth: 50,
};

export const quoteWidth = (value: number) =>
  Math.max(10, Math.min(120, Number(value) || defaultData.maxWidth));
