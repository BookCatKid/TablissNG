import fixture from "../../../../e2e/fixtures/nba-scoreboard.json";
import { TEAMS } from "./teams";

describe("nba/teams", () => {
  it("lists all 30 teams", () => {
    expect(TEAMS).toHaveLength(30);
    expect(new Set(TEAMS.map((team) => team.id)).size).toBe(30);
  });

  it("is sorted by name", () => {
    const sorted = [...TEAMS].sort((a, b) => a.name.localeCompare(b.name));
    expect(TEAMS).toEqual(sorted);
  });

  it("covers every team in the fixture", () => {
    const ids = new Set(TEAMS.map((team) => team.id));
    for (const event of fixture.events) {
      for (const competitor of event.competitions[0].competitors) {
        expect(ids.has(competitor.team.id)).toBe(true);
      }
    }
  });
});
