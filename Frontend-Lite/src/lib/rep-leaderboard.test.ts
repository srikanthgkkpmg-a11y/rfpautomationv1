import { describe, expect, it } from "vitest";
import { selectRepLeaderboard } from "./rep-leaderboard";

const reps = [
  { name: "Sixth", attainment: 50 },
  { name: "Second", attainment: 90 },
  { name: "First", attainment: 100 },
  { name: "Fifth", attainment: 60 },
  { name: "Third", attainment: 80 },
  { name: "Fourth", attainment: 70 },
];

describe("selectRepLeaderboard", () => {
  it("shows the top five when the user is in the top five, including fifth place", () => {
    expect(selectRepLeaderboard(reps, "Fifth").map((rep) => rep.name)).toEqual(["First", "Second", "Third", "Fourth", "Fifth"]);
  });

  it("shows the top four plus the user outside the top five without changing the full roster", () => {
    const original = [...reps];
    expect(selectRepLeaderboard(reps, "Sixth").map((rep) => rep.name)).toEqual(["First", "Second", "Third", "Fourth", "Sixth"]);
    expect(reps).toEqual(original);
  });

  it("shows all reps when fewer than five are available", () => {
    expect(selectRepLeaderboard(reps.slice(0, 2), "Sixth").map((rep) => rep.name)).toEqual(["Second", "Sixth"]);
    expect(selectRepLeaderboard([], "Sixth")).toEqual([]);
  });

  it("uses name ordering for tied attainment and keeps the top five for an absent user", () => {
    const tied = ["F", "E", "D", "C", "B", "A"].map((name) => ({ name, attainment: 80 }));
    expect(selectRepLeaderboard(tied, "F").map((rep) => rep.name)).toEqual(["A", "B", "C", "D", "F"]);
    expect(selectRepLeaderboard(tied, "Unknown").map((rep) => rep.name)).toEqual(["A", "B", "C", "D", "E"]);
  });
});
