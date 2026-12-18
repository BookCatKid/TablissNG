import { JokeAPICategory, JokeAPIResponse } from "./types";

const url = "https://v2.jokeapi.dev/joke";

export async function getJoke(
  categories: JokeAPICategory[],
  locale: string,
  signal: AbortSignal,
) {
  const languageUrlParameter = `lang=${locale}`;
  const safeModeUrlParameter = "safe-mode";
  const categoriesUrlParameter = categories.join(",");

  const res = await fetch(
    // Note: We will always ask jokeapi to return safe jokes for everyone.
    // This is to comply with content policies (i.e. Hate speech) for all platforms.
    `${url}/${categoriesUrlParameter}?${safeModeUrlParameter}&${languageUrlParameter}`,
    { signal },
  );
  if (!res.ok) throw new Error(`Joke request failed: ${res.status}`);
  const body: JokeAPIResponse = await res.json();

  return {
    ...body,
    timestamp: Date.now(),
  };
}
