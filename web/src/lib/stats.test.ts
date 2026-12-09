import { describe, expect, it } from "vitest";
import { readingStreak } from "./stats";

const now = new Date("2026-12-08T15:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("readingStreak", () => {
  it("is 0 with no sessions", () => expect(readingStreak([], now)).toBe(0));
  it("counts consecutive days including today", () => expect(readingStreak([daysAgo(0), daysAgo(1), daysAgo(2)], now)).toBe(3));
  it("doesn't break before today's session", () => expect(readingStreak([daysAgo(1), daysAgo(2)], now)).toBe(2));
  it("stops at a gap", () => expect(readingStreak([daysAgo(0), daysAgo(1), daysAgo(3)], now)).toBe(2));
  it("counts multiple sessions on one day once", () => expect(readingStreak([daysAgo(0), daysAgo(0), daysAgo(1)], now)).toBe(2));
});
