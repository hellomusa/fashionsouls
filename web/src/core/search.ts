/** Wardrobe search: name, type filters and colour matching. Ported from browse.js. */
import type { ItemType } from "./games";
import { hexToLab, isHex, itemDistance } from "./colour";
import type { Item } from "./catalog";

export interface SearchQuery {
  text: string;
  types: ReadonlySet<ItemType>;
  /** "#rrggbb" to rank by colour, or null. */
  colour: string | null;
  /** 0 = main colour only, 1 = accents only. */
  secondaryWeight: number;
  /** Maximum colour distance to include. */
  tolerance: number;
}

export interface SearchHit {
  item: Item;
  /** Colour distance, when searching by colour. */
  distance: number | null;
}

export function searchItems(items: readonly Item[], query: SearchQuery): SearchHit[] {
  const text = query.text.trim().toLowerCase();
  const pool = items.filter(
    (item) => (query.types.size === 0 || query.types.has(item.type)) && (!text || item.name.toLowerCase().includes(text)),
  );
  if (!query.colour || !isHex(query.colour)) return pool.map((item) => ({ item, distance: null }));
  const target = hexToLab(query.colour);
  return pool
    .map((item) => ({ item, distance: itemDistance(target, item, query.secondaryWeight) }))
    .filter((hit) => hit.distance <= query.tolerance)
    .sort((a, b) => a.distance - b.distance);
}

/** Friendly closeness score shown on cards: distance 0 → 100%, 30 → 0% (never below 1%). */
export function matchPercent(distance: number): number {
  return Math.max(1, Math.round(100 - (distance / 30) * 100));
}
