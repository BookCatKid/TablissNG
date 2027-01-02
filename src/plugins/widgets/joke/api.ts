import { capture } from "../../../errorHandler";
import {
  isJokeError,
  JokeAPICategory,
  JokeAPIResponse,
  normalizeCategories,
} from "./types";

const url = "https://v2.jokeapi.dev/joke";

export async function getJoke(categories: JokeAPICategory[], locale: string) {
  const languageUrlParameter = `lang=${locale}`;
  const safeModeUrlParameter = "safe-mode";
  const categoriesUrlParameter = normalizeCategories(categories).join(",");

  const res = await fetch(
    // Note: We will always ask jokeapi to return safe jokes for everyone.
    // This is to comply with content policies (i.e. Hate speech) for all platforms.
    `${url}/${categoriesUrlParameter}?${safeModeUrlParameter}&${languageUrlParameter}`,
  );
  const body: JokeAPIResponse = JSON.parse(await res.text());
  if (!res.ok || (isJokeError(body) && body.internalError)) {
    const reason =
      isJokeError(body) && Number.isSafeInteger(body.code)
        ? "provider code " + body.code
        : res.ok
          ? "internal error"
          : "HTTP " + res.status;
    capture(new Error("Joke request failed: " + reason));
  }

  return {
    ...body,
    timestamp: Date.now(),
  };
}
