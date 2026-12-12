import { describe, expect, it } from "vitest";

import {
  computeScores,
  generateRoomCode,
  maxRoundsFor,
  normalizeCode,
  pointsSchema,
  rankPlayers,
} from "@/lib/game-logic";

describe("scoring", () => {
  it("adds the host's points only to the player who answered correctly", () => {
    const scores = computeScores(
      ["a", "b"],
      [
        { playerId: "a", points: 10 },
        { playerId: "a", points: 5 },
      ],
    );
    expect(scores.get("a")).toBe(15);
    expect(scores.get("b")).toBe(0);
  });

  it("never deducts points: zero and negative amounts are rejected", () => {
    expect(pointsSchema.safeParse(0).success).toBe(false);
    expect(pointsSchema.safeParse(-5).success).toBe(false);
    expect(pointsSchema.safeParse(10).success).toBe(true);
  });

  it("ranks by score and gives equal scores the same rank", () => {
    const ranked = rankPlayers([
      { name: "x", score: 5 },
      { name: "y", score: 20 },
      { name: "z", score: 20 },
    ]);
    expect(ranked.map((p) => [p.name, p.rank])).toEqual([
      ["y", 1],
      ["z", 1],
      ["x", 3],
    ]);
  });
});

describe("room codes and settings", () => {
  it("creates a 6-digit code", () => {
    expect(generateRoomCode()).toMatch(/^[1-9]\d{5}$/);
  });

  it("reads a code typed with Arabic digits", () => {
    expect(normalizeCode("١٢٣ ٤٥٦")).toBe("123456");
  });

  it("limits rounds to the questions in the chosen categories", () => {
    expect(maxRoundsFor(["a", "b"], { a: 12, b: 12, c: 12 })).toBe(24);
  });
});
