import { describe, expect, it } from "vitest";
import { inkOn, liveryOf } from "./liveries";
import { SYSTEMS } from "./systems.config";

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe("machine colours", () => {
  it.each(SYSTEMS.map((s) => s.id))("%s has lettering that can be read", (id) => {
    const { shell, accent } = liveryOf(id);
    expect(contrast(shell, inkOn(shell))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(accent, inkOn(accent))).toBeGreaterThanOrEqual(4.5);
  });
});
