/** Optional equipment stats: pages/<game>/stats.json, built by tools/fetch_stats.py. */
import { z } from "zod";
import { getGame, type GameKey } from "./games";
import { dataUrl } from "./catalog";

export const StatsSchema = z.object({
  source: z.string().optional(),
  stats: z.record(
    z.string(),
    z.object({
      w: z.number().optional(),
      req: z.record(z.string(), z.number()).optional(),
    }),
  ),
});
export type Stats = z.infer<typeof StatsSchema>;

const cache = new Map<GameKey, Promise<Stats | null>>();

/** Resolves to null when the game has no stats or they fail to load. */
export function loadStats(gameKey: GameKey, fetcher: typeof fetch = fetch): Promise<Stats | null> {
  if (!getGame(gameKey)?.stats) return Promise.resolve(null);
  let promise = cache.get(gameKey);
  if (!promise) {
    promise = fetcher(dataUrl(gameKey, "stats.json"))
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {
        const parsed = StatsSchema.safeParse(data);
        return parsed.success ? parsed.data : null;
      })
      .catch(() => null);
    cache.set(gameKey, promise);
  }
  return promise;
}

export type EquipRoll = { name: "Light" | "Medium" | "Heavy" | "Overloaded"; ratio: number };

/** Elden Ring's equip-load rolls, by share of max equip load. */
export function equipRoll(weight: number, maxLoad: number): EquipRoll | null {
  if (!(maxLoad > 0)) return null;
  const ratio = weight / maxLoad;
  const name = ratio < 0.3 ? "Light" : ratio < 0.7 ? "Medium" : ratio <= 1 ? "Heavy" : "Overloaded";
  return { name, ratio };
}

export const formatWeight = (value: number): string => value.toFixed(1);
