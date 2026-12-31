/** How well a name answers what was typed: lower is better, -1 is no answer. */
export function rank(name: string, more: string, query: string): number {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  const title = name.toLowerCase();
  const all = `${title} ${more.toLowerCase()}`;
  if (!words.every((w) => all.includes(w))) return -1;
  const q = words.join(" ");
  if (title === q) return 0;
  if (title.startsWith(q)) return 1;
  // the start of any word in the title beats the middle of one
  if (new RegExp(`(^|[^a-z0-9])${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) return 2;
  return words.every((w) => title.includes(w)) ? 3 : 4;
}

/** the best few, best first; equals keep the order they came in */
export function best<T>(list: T[], query: string, words: (item: T) => [string, string], limit: number): T[] {
  return list
    .map((item) => ({ item, score: rank(...words(item), query) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((x) => x.item);
}
