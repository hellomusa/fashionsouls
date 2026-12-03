/** Colour-led suggestions: Complete the look, Shuffle and per-slot alternatives. */
import { SLOTS, getSlot, type SlotId } from "./games";
import { hexToLab, itemDistance } from "./colour";
import { itemKey, toRef, type Item } from "./catalog";
import type { Outfit } from "./outfit";

/** How much accent colours count when matching pieces to each other. */
const SECONDARY_WEIGHT = 0.35;
/** Shuffle picks at random among this many closest matches per slot. */
const SHUFFLE_POOL = 8;
/** Slots filled in this order, so the biggest pieces set the palette. */
const FILL_ORDER: readonly SlotId[] = ["chest", "legs", "head", "hands", "main", "off"];

export type Random = () => number;

export interface Ranked {
  item: Item;
  score: number;
}

/** Items for a slot's natural type, scored against reference colours (lower is closer). */
export function rankForSlot(
  items: readonly Item[],
  slotId: SlotId,
  references: readonly string[],
  exclude: ReadonlySet<string> = new Set(),
): Ranked[] {
  const primaryType = getSlot(slotId).accepts[0];
  const pool = items.filter((item) => item.type === primaryType && !exclude.has(itemKey(item)));
  if (!references.length) return pool.map((item) => ({ item, score: 0 }));
  const labs = references.map(hexToLab);
  return pool
    .map((item) => ({ item, score: Math.min(...labs.map((lab) => itemDistance(lab, item, SECONDARY_WEIGHT))) }))
    .sort((a, b) => a.score - b.score);
}

/** Primary colours of the worn pieces, optionally limited to some slots. */
export function outfitColours(outfit: Outfit, byKey: ReadonlyMap<string, Item>, slots?: readonly SlotId[]): string[] {
  return (Object.entries(outfit) as [SlotId, Outfit[SlotId]][])
    .filter(([slotId]) => !slots || slots.includes(slotId))
    .map(([, entry]) => entry && byKey.get(itemKey(entry)))
    .filter((item): item is Item => !!item)
    .map((item) => item.primaryColor);
}

function pick<T>(list: readonly T[], random: Random): T | undefined {
  return list[Math.floor(random() * list.length)];
}

const usedKeys = (outfit: Outfit) => new Set(Object.values(outfit).map((entry) => itemKey(entry)));

/** Fill empty slots with the closest matches to what's worn. Null when nothing is worn. */
export function complete(items: readonly Item[], outfit: Outfit, byKey: ReadonlyMap<string, Item>): Outfit | null {
  const references = outfitColours(outfit, byKey);
  if (!references.length) return null;
  const next: Outfit = { ...outfit };
  const used = usedKeys(outfit);
  for (const slot of SLOTS) {
    if (next[slot.id]) continue;
    const best = rankForSlot(items, slot.id, references, used)[0];
    if (best) {
      next[slot.id] = toRef(best.item);
      used.add(itemKey(best.item));
    }
  }
  return next;
}

/**
 * Re-roll every unlocked slot with a random pick from the closest matches.
 * Locked pieces set the palette; with none, a random anchor piece does, so
 * every roll still holds together.
 */
export function shuffle(
  items: readonly Item[],
  outfit: Outfit,
  byKey: ReadonlyMap<string, Item>,
  isLocked: (slotId: SlotId) => boolean = () => false,
  random: Random = Math.random,
): Outfit {
  const next: Outfit = {};
  for (const slot of SLOTS) {
    const worn = outfit[slot.id];
    if (worn && isLocked(slot.id)) next[slot.id] = worn;
  }
  let references = outfitColours(next, byKey);
  const used = usedKeys(next);
  const order = FILL_ORDER.filter((id) => !next[id]);

  if (!references.length) {
    const anchorSlot = order.includes("chest") ? "chest" : order[0];
    if (!anchorSlot) return next;
    const anchor = pick(rankForSlot(items, anchorSlot, []), random);
    if (!anchor) return next;
    next[anchorSlot] = toRef(anchor.item);
    used.add(itemKey(anchor.item));
    references = [anchor.item.primaryColor];
  }

  for (const slotId of order) {
    if (next[slotId]) continue;
    const choice = pick(rankForSlot(items, slotId, references, used).slice(0, SHUFFLE_POOL), random);
    if (choice) {
      next[slotId] = toRef(choice.item);
      used.add(itemKey(choice.item));
    }
  }
  return next;
}

/** Alternatives for one slot, closest to the rest of the outfit first. */
export function alternatives(
  items: readonly Item[],
  outfit: Outfit,
  byKey: ReadonlyMap<string, Item>,
  slotId: SlotId,
  limit = 12,
): Item[] {
  const others = (Object.keys(outfit) as SlotId[]).filter((id) => id !== slotId);
  const references = outfitColours(outfit, byKey, others);
  return rankForSlot(items, slotId, references)
    .slice(0, limit)
    .map((entry) => entry.item);
}
