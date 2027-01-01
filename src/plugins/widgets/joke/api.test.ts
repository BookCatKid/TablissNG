import { formatErrorLog } from "../../../errorHandler";
import { getJoke } from "./api";

test("keeps provider text out of JokeAPI error reports", async () => {
  const body = { error: true, internalError: true, code: "provider text" };
  rstest.stubGlobal("fetch", async () => Response.json(body));
  try {
    await expect(
      getJoke(["any"], "en", new AbortController().signal),
    ).resolves.toMatchObject(body);
    const report = formatErrorLog();
    expect(report).toContain("Joke request failed: internal error");
    expect(report).not.toContain(body.code);
  } finally {
    rstest.unstubAllGlobals();
  }
});
