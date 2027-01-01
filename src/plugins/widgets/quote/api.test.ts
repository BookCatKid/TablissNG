import { getQuote } from "./api";

const signal = new AbortController().signal;
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Hitokoto quotes", () => {
  it("requests each selected category and preserves the original punctuation", async () => {
    globalThis.fetch = async (url, options) => {
      expect(options?.signal).toBe(signal);
      expect(String(url)).toBe("https://v1.hitokoto.cn/?c=d&c=i");
      return Response.json({
        hitokoto: " 举头望明月，低头思故乡。 ",
        from_who: "李白",
        from: "静夜思",
      });
    };

    await expect(
      getQuote("hitokoto", signal, ["d", "i"]),
    ).resolves.toMatchObject({
      quote: "举头望明月，低头思故乡。",
      author: "李白 《静夜思》",
    });
  });

  it("omits the filter when nothing is selected and handles a missing author", async () => {
    globalThis.fetch = async (url) => {
      expect(String(url)).toBe("https://v1.hitokoto.cn/");
      return Response.json({
        hitokoto: "学而时习之，不亦说乎？",
        from: "论语",
        from_who: null,
      });
    };

    await expect(getQuote("hitokoto", signal, [])).resolves.toMatchObject({
      quote: "学而时习之，不亦说乎？",
      author: "《论语》",
    });
  });

  it("rejects an empty quote so it cannot replace the cache", async () => {
    globalThis.fetch = async () => Response.json({ hitokoto: " " });
    await expect(getQuote("hitokoto", signal, [])).rejects.toThrow();
  });
});
