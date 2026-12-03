import { useSyncExternalStore } from "react";
import {
  createOutfitStore,
  createOwnedStore,
  createPresetStore,
  loadCatalog,
  type Catalog,
  type GameKey,
  type OutfitStore,
  type OwnedStore,
  type PresetStore,
} from "../core";

/** Read any core store (subscribe + getSnapshot) as React state. */
export function useStore<T>(store: { subscribe(fn: () => void): () => void; getSnapshot(): T }): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/** One store per game, shared by every component that asks for it. */
function perGame<S>(make: (key: GameKey) => S): (key: GameKey) => S {
  const cache = new Map<GameKey, S>();
  return (key) => {
    let store = cache.get(key);
    if (!store) cache.set(key, (store = make(key)));
    return store;
  };
}

export const outfitStore: (key: GameKey) => OutfitStore = perGame((key) => createOutfitStore(key));
export const ownedStore: (key: GameKey) => OwnedStore = perGame((key) => createOwnedStore(key));
export const presetStore: (key: GameKey) => PresetStore = perGame((key) => createPresetStore(key));

/**
 * Catalog promise for React 19's use(). Cached per game, so it's stable across
 * renders and a second visit to a room doesn't fetch again. A failed load is
 * forgotten, so the next visit retries.
 */
const catalogs = new Map<GameKey, Promise<Catalog>>();
export function loadCatalogCached(gameKey: GameKey): Promise<Catalog> {
  let promise = catalogs.get(gameKey);
  if (!promise) {
    promise = loadCatalog(gameKey);
    promise.catch(() => catalogs.delete(gameKey));
    catalogs.set(gameKey, promise);
  }
  return promise;
}
