/**
 * Armour sets. The data has no set field, so sets come from names, which
 * follow two patterns: "Alva Helm / Alva Armor / ..." and "Helm of Favor /
 * Armor of Favor / ...". A set needs at least three of the four armour slots.
 * Variants such as "(Altered)" fill a slot only when the base piece is missing.
 */
import { ARMOUR_TYPES, type ItemType } from "./games";
import type { Item } from "./catalog";

export interface ArmourSet {
  key: string;
  name: string;
  pieces: Partial<Record<ItemType, Item>>;
  /** Pieces in head, chest, hands, legs order. */
  list: Item[];
}

const MIN_PIECES = 3;
const isVariant = (name: string) => name.includes("(");

/** Group key and display label for a piece's set, or null if the name can't belong to one. */
export function setKey(name: string): { key: string; label: string } | null {
  const base = name.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const of = base.match(/^(.+?)\s+of\s+(the\s+)?(.+)$/i);
  if (of && of[1] && of[3] && of[1].split(/\s+/).length <= 2) {
    return { key: `of ${of[3]}`.toLowerCase(), label: of[3] };
  }
  const words = base.split(/\s+/);
  if (words.length < 2) return null;
  const label = words.slice(0, -1).join(" ");
  return { key: label.toLowerCase(), label };
}

const cache = new WeakMap<readonly Item[], ArmourSet[]>();

export function armourSets(items: readonly Item[]): ArmourSet[] {
  const cached = cache.get(items);
  if (cached) return cached;
  const groups = new Map<string, Omit<ArmourSet, "list">>();
  for (const item of items) {
    if (!ARMOUR_TYPES.includes(item.type)) continue;
    const found = setKey(item.name);
    if (!found) continue;
    let group = groups.get(found.key);
    if (!group) {
      group = { key: found.key, name: found.label, pieces: {} };
      groups.set(found.key, group);
    }
    const current = group.pieces[item.type];
    if (!current || (isVariant(current.name) && !isVariant(item.name))) group.pieces[item.type] = item;
  }
  const sets = [...groups.values()]
    .filter((set) => Object.keys(set.pieces).length >= MIN_PIECES)
    .map((set) => ({
      ...set,
      list: ARMOUR_TYPES.map((type) => set.pieces[type]).filter((item): item is Item => !!item),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  cache.set(items, sets);
  return sets;
}
