import { Palette } from "./types";

export async function getRandomColorPalette(
  signal: AbortSignal,
): Promise<Palette> {
  const data = {
    model: "default",
    input: ["N", "N", "N", "N", "N"],
  };
  // HTTP is intentional as colormind doesn't support HTTPS
  const res = await fetch("http://colormind.io/api/", {
    method: "POST",
    signal,
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    throw new Error(`API request failed with status ${res.status}`);
  }

  const body = JSON.parse(await res.text());

  if (!body || !Array.isArray(body.result)) {
    throw new Error("Invalid API response format");
  }

  return {
    palette: body.result,
    timestamp: Date.now(),
  };
}
