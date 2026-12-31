import { describe, expect, it } from "vitest";
import { best, rank } from "./search";

describe("rank", () => {
  it("puts the exact name first, then its beginning, then a later word, then any part", () => {
    const at = (name: string) => rank(name, "", "lan");
    expect([at("Lan"), at("Lan Master"), at("Super Lan"), at("Atlantis")]).toEqual([0, 1, 2, 3]);
  });
  it("finds a machine by its other name, after games of that name", () => {
    expect(rank("Mega Drive", "genesis sega", "genesis")).toBe(4);
  });
  it("needs every word", () => {
    expect(rank("Old Towers", "genesis", "old genesis")).toBe(4);
    expect(rank("Old Towers", "genesis", "old nes game")).toBe(-1);
  });
  it("takes signs as they are typed", () => {
    expect(rank("C++ Quest (beta)", "", "c++")).toBe(1);
    expect(rank("Anything", "", "(")).toBe(-1);
  });
});

describe("best", () => {
  it("cuts to the limit and keeps equal answers in order", () => {
    const list = ["Boat", "Bat", "Ball", "Zoo"];
    expect(best(list, "b", (s) => [s, ""], 2)).toEqual(["Boat", "Bat"]);
  });
});
