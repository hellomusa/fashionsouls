/**
 * Checks the real item data: every entry validates, names are unique per
 * type, and every icon file exists. Replaces checking these by hand.
 */
import { RawItemSchema } from "./catalog";
import { StatsSchema } from "./stats";
import { PIECE_COUNTS, getGame } from "./games";
import { catalog, fileExists, gameKeys, rawItems, readJson } from "../test/fixtures";

describe.each(gameKeys)("%s data", (gameKey) => {
  const raw = rawItems(gameKey) as unknown[];

  it("is a non-empty list where every entry matches the schema", () => {
    expect(raw.length).toBeGreaterThan(0);
    const problems = raw.flatMap((entry, index) => {
      const result = RawItemSchema.safeParse(entry);
      return result.success ? [] : [`#${index} ${(entry as { name?: string }).name}: ${result.error.issues[0]?.message}`];
    });
    expect(problems).toEqual([]);
  });

  it("matches the piece count shown before data loads", () => {
    expect(raw.length).toBe(PIECE_COUNTS[gameKey]);
  });

  it("has no duplicate name within a type", () => {
    const seen = new Set<string>();
    const dupes = catalog(gameKey).items.flatMap((item) => {
      const key = `${item.type}:${item.name}`;
      if (seen.has(key)) return [key];
      seen.add(key);
      return [];
    });
    expect(dupes).toEqual([]);
  });

  it("has an icon and an HD image for every item", () => {
    const missing = catalog(gameKey).items.flatMap((item) => [
      ...(fileExists(`pages/${gameKey}/icons/${item.image}`) ? [] : [`icons/${item.image}`]),
      ...(fileExists(`pages/${gameKey}/hd/${item.image}`) ? [] : [`hd/${item.image}`]),
    ]);
    expect(missing).toEqual([]);
  });

  it.runIf(getGame(gameKey)?.stats)("has valid stats.json", () => {
    expect(StatsSchema.safeParse(readJson(`pages/${gameKey}/stats.json`)).success).toBe(true);
  });
});
