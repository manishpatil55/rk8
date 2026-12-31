import { describe, expect, it } from "vitest";
import { nearest } from "./spatial";

const box = (x: number, y: number, w = 100, h = 100) => ({ left: x, right: x + w, top: y, bottom: y + h });

describe("moving the focus with a controller", () => {
  /* a shelf, three wide:  0 1 2 / 3 4 5 / 6 */
  const grid = [0, 1, 2, 3, 4, 5, 6].map((i) => box((i % 3) * 120, Math.floor(i / 3) * 140));
  const from = (i: number, dir: "up" | "down" | "left" | "right") => nearest(grid[i]!, grid, dir);

  it("walks a grid the way it looks", () => {
    expect(from(4, "up")).toBe(1);
    expect(from(4, "down")).toBe(6);
    expect(from(4, "left")).toBe(3);
    expect(from(4, "right")).toBe(5);
  });
  it("stops at the edges instead of jumping to another row", () => {
    expect(from(0, "left")).toBe(-1);
    expect(from(0, "up")).toBe(-1);
    expect(from(6, "down")).toBe(-1);
  });
  it("finds a wide bar above, even far to the side", () => {
    expect(nearest(box(500, 300), [box(0, 0, 200, 40), box(480, 900)], "up")).toBe(0);
  });
});
