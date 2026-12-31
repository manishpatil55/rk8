import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* a shelf in memory in place of the browser's storage */
const store = new Map<string, Map<string, unknown>>();
const at = (name: string) => store.get(name) ?? store.set(name, new Map()).get(name)!;
vi.mock("./idb", async (original) => ({
  ...(await original<typeof import("./idb")>()),
  idbAll: async (name: string) => [...at(name).values()],
  idbGet: async (name: string, key: string) => at(name).get(key),
  tx: async (_: string[], __: string, run: (t: unknown) => void) =>
    run({
      objectStore: (name: string) => ({
        put: (v: unknown, k: string) => at(name).set(k, v),
        delete: (k: unknown) => typeof k === "string" && at(name).delete(k),
      }),
    }),
}));

const { listGames, putBack, takeOff } = await import("./shelf");
const titles = async () => (await listGames()).map((g) => g.title);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("IDBKeyRange", { bound: () => ({}) });
  store.clear();
  for (const id of ["a", "b"]) at("games").set(id, { id, title: `Game ${id}`, files: [] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("taking a game off the shelf", () => {
  it("hides it at once and deletes it only when the time to undo is over", async () => {
    takeOff("a", false, 1000);
    expect(await titles()).toEqual(["Game b"]);
    expect(at("games").has("a")).toBe(true);
    await vi.advanceTimersByTimeAsync(1001);
    expect(at("games").has("a")).toBe(false);
    expect(at("games").has("b")).toBe(true);
  });
  it("puts it back as it was, and it stays", async () => {
    takeOff("a", true, 1000);
    putBack("a");
    expect(await titles()).toEqual(["Game a", "Game b"]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(at("games").has("a")).toBe(true);
  });
  it("keeps count of several at once", async () => {
    takeOff("a", false, 1000);
    takeOff("b", false, 1000);
    putBack("b");
    await vi.advanceTimersByTimeAsync(1001);
    expect(await titles()).toEqual(["Game b"]);
  });
});
