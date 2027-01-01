import { SECONDS } from "../../../utils";
import { bibleVerses } from "./bibleVerses";
import { Quote } from "./types";

async function request(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Quote request failed: ${res.status}`);
  return res;
}

async function getDeveloperExcuse(signal: AbortSignal) {
  const res = await request(
    "https://api.tabliss.io/v1/developer-excuses",
    signal,
  );
  const body = JSON.parse(await res.text());
  return { quote: body.data };
}

async function getRandomQuotableQuote(signal: AbortSignal) {
  for (const host of [
    "http://api.quotable.io",
    "https://api.quotable.io",
    "https://quotable.vercel.app",
  ]) {
    try {
      const res = await request(`${host}/quotes/random?limit=1`, signal);
      const [quote] = JSON.parse(await res.text());
      return { quote: quote.content, author: quote.author };
    } catch {
      signal.throwIfAborted();
    }
  }
  throw new Error("Quotable unavailable");
}

async function getRandomDwylQuote(signal: AbortSignal) {
  const res = await request(
    "https://raw.githubusercontent.com/dwyl/quotes/refs/heads/main/quotes.json",
    signal,
  );
  const body = JSON.parse(await res.text());
  const quote = body[Math.floor(Math.random() * body.length)];
  return { quote: quote.text, author: quote.author };
}

async function getRandomBibleVerse(signal: AbortSignal): Promise<{
  quote: string;
  author: string | undefined;
}> {
  try {
    // Try to fetch from remote source first
    const res = await request(
      "https://raw.githubusercontent.com/lquartararo/versescraper/refs/heads/main/bibleVerses.ts",
      AbortSignal.any([signal, AbortSignal.timeout(5 * SECONDS)]),
    );
    const text = await res.text();

    // Extract the array from the text content
    const match = text.match(/export const bibleVerses = (\[[\s\S]*\]);/);
    if (!match) {
      throw new Error("Could not parse remote bible verses");
    }

    const remoteVerses = JSON.parse(match[1]);
    const verse = remoteVerses[Math.floor(Math.random() * remoteVerses.length)];

    return {
      quote: verse.quote,
      author: verse.author,
    };
  } catch {
    signal.throwIfAborted();
    // Fall back to local verses if fetch fails
    const verse = bibleVerses[Math.floor(Math.random() * bibleVerses.length)];
    return {
      quote: verse.quote,
      author: verse.author,
    };
  }
}

async function getHitokotoQuote(categories: string[], signal: AbortSignal) {
  const url = new URL("https://v1.hitokoto.cn/");
  for (const category of categories) url.searchParams.append("c", category);

  const res = await request(url.toString(), signal);
  const { hitokoto, from, from_who } = JSON.parse(await res.text());
  if (typeof hitokoto !== "string" || !hitokoto.trim()) {
    throw new Error("Invalid Hitokoto quote");
  }

  const source = from?.trim();
  const author = [from_who?.trim(), source && `《${source}》`]
    .filter(Boolean)
    .join(" ");

  return {
    quote: hitokoto.trim(),
    author: author || undefined,
  };
}

const providers: Record<
  string,
  (signal: AbortSignal) => Promise<Omit<Quote, "timestamp">>
> = {
  developerexcuses: getDeveloperExcuse,
  randomBible: getRandomBibleVerse,
  dwyl: getRandomDwylQuote,
  quotable: getRandomQuotableQuote,
};

export async function getQuote(
  category: string,
  signal: AbortSignal,
  categories: string[] = [],
): Promise<Quote> {
  if (category === "hitokoto") {
    // Hitokoto supplies its own punctuation, including full-width sentence endings.
    const data = await getHitokotoQuote(categories, signal);
    return { ...data, timestamp: Date.now() };
  }
  const provider = providers[category];
  if (!provider) throw new Error("Unknown quote category");
  const data = await provider(signal);
  return { ...data, quote: cleanQuote(data.quote), timestamp: Date.now() };
}

function cleanQuote(quote: string) {
  // We remove whitespaces at the beginning and the end of the quote.
  quote = quote.trim();

  // We change all straight quotes (' and ") following a non-whitespace character by
  // a closing curvy quote (’).
  const singleStraightQuote = new RegExp(/(\S)'|"/, "g");
  quote = quote.replace(singleStraightQuote, "$1’");

  // We now change all remaining straight quotes (all following a whitespace
  // character) by an opening curvy quote (‘).
  const openingStraightQuote = new RegExp(/(^|\s)'|"/, "g");
  quote = quote.replace(openingStraightQuote, "$1‘");

  // We replace all series of three dots or more by a proper ellipsis (…).
  const threeDots = new RegExp(/\.{3,}/, "g");
  quote = quote.replace(threeDots, "…");

  // We replace all series of spaces by a single one.
  const spaces = new RegExp(/\s{2,}/, "g");
  quote = quote.replace(spaces, " ");

  // We replace all dashes between whitespace characters by a proper em dash (—).
  const dash = new RegExp(/\s-\s/, "g");
  quote = quote.replace(dash, "—");

  // We add a period at the end of the quote if need be.
  const closingPunctuation = new RegExp(/[.?!…’]$/);
  if (!quote.match(closingPunctuation)) quote = quote + ".";

  return quote;
}
