/** Pieces the player has marked as owned, per game. */
import type { GameKey } from "./games";
import { itemKey, type ItemRef } from "./catalog";
import { store as defaultStore, type KeyValueStore } from "./storage";

export interface OwnedStore {
  getSnapshot(): ReadonlySet<string>;
  subscribe(listener: () => void): () => void;
  has(item: Pick<ItemRef, "name" | "image">): boolean;
  toggle(item: Pick<ItemRef, "name" | "image">): boolean;
}

export function createOwnedStore(gameKey: GameKey, kv: KeyValueStore = defaultStore): OwnedStore {
  const key = `${gameKey}:owned`;
  const stored = kv.get<unknown>(key, []);
  let owned: ReadonlySet<string> = new Set(
    (Array.isArray(stored) ? stored : []).filter((id): id is string => typeof id === "string"),
  );
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => owned,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    has: (item) => owned.has(itemKey(item)),
    toggle(item) {
      const id = itemKey(item);
      const next = new Set(owned);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      owned = next;
      kv.set(key, [...owned]);
      listeners.forEach((fn) => fn());
      return owned.has(id);
    },
  };
}
