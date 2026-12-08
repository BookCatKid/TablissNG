import { getOverflowEdges } from "./useOverflowEdges";

describe("nba/getOverflowEdges", () => {
  it("fades neither edge when everything fits", () => {
    expect(
      getOverflowEdges({ scrollTop: 0, clientHeight: 300, scrollHeight: 300 }),
    ).toEqual({ top: false, bottom: false });
  });

  it("fades the bottom when more is below", () => {
    expect(
      getOverflowEdges({ scrollTop: 0, clientHeight: 300, scrollHeight: 700 }),
    ).toEqual({ top: false, bottom: true });
  });

  it("fades both edges part way down", () => {
    expect(
      getOverflowEdges({
        scrollTop: 200,
        clientHeight: 300,
        scrollHeight: 700,
      }),
    ).toEqual({ top: true, bottom: true });
  });

  it("fades the top once scrolled to the end", () => {
    expect(
      getOverflowEdges({
        scrollTop: 400,
        clientHeight: 300,
        scrollHeight: 700,
      }),
    ).toEqual({ top: true, bottom: false });
  });

  it("ignores a pixel of rounding at either edge", () => {
    expect(
      getOverflowEdges({
        scrollTop: 0.5,
        clientHeight: 300,
        scrollHeight: 301,
      }),
    ).toEqual({ top: false, bottom: false });
  });
});
