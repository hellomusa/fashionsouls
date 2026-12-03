import { useMemo, useSyncExternalStore } from "react";
import {
  createOutfitStore,
  createOwnedStore,
  loadCatalog,
  type Catalog,
  type GameKey,
  type OutfitStore,
  type OwnedStore,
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

/** Catalog promise for React 19's use(); cached, so it's stable across renders. */
export function useCatalogPromise(gameKey: GameKey): Promise<Catalog> {
  return useMemo(() => loadCatalog(gameKey), [gameKey]);
}
