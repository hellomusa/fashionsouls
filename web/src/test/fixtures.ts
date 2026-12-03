/** Helpers for tests that read the real data in ../pages. */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { GAMES, type GameKey } from "../core/games";
import { parseCatalog, type Catalog } from "../core/catalog";
import type { KeyValueStore } from "../core/storage";

/** Tests run from web/, so the repo root is one level up. */
export const REPO_ROOT = resolve(process.cwd(), "..") + "/";

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(REPO_ROOT + path, "utf8"));
}

export function rawItems(gameKey: GameKey): unknown {
  return readJson(`pages/${gameKey}/typed_items_for_web.json`);
}

export function catalog(gameKey: GameKey): Catalog {
  return parseCatalog(gameKey, rawItems(gameKey));
}

export const gameKeys = GAMES.map((game) => game.key);

export const fileExists = (path: string) => existsSync(REPO_ROOT + path);

/** In-memory KeyValueStore for store tests. */
export function memoryStore(initial: Record<string, unknown> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    data,
    get: <T,>(key: string, fallback: T) => (data.has(key) ? (JSON.parse(data.get(key)!) as T) : fallback),
    set: (key, value) => void data.set(key, JSON.stringify(value)),
  };
}

/** Deterministic PRNG (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
