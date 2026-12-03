/** Site-wide configuration: brand, games, item types and outfit slots. */

export const BRAND = {
  name: "Fashion Souls",
  tagline: "Colour-matched armour for Souls games",
} as const;

export type GameKey = "eldenring" | "bloodborne" | "demonssouls" | "ds1" | "ds2" | "ds3";

export interface Game {
  key: GameKey;
  title: string;
  /** Shorter title for tight spaces. */
  short?: string;
  /** Cover image name in resources/grid-images. */
  cover: string;
  /** Whether pages/<game>/stats.json exists. */
  stats?: boolean;
  /** Label for the "shields" type, where the game calls it something else. */
  offhand?: string;
  /** Wiki base URL for games whose data carries no links. */
  wiki?: string;
}

export const GAMES: readonly Game[] = [
  { key: "eldenring", title: "Elden Ring", cover: "elden-ring", stats: true },
  { key: "bloodborne", title: "Bloodborne", cover: "bloodborne", offhand: "Firearms" },
  { key: "demonssouls", title: "Demon's Souls", cover: "demons-souls", wiki: "https://demonssouls.wiki.fextralife.com/" },
  { key: "ds1", title: "Dark Souls Remastered", short: "Dark Souls", cover: "dark-souls", wiki: "https://darksouls.wiki.fextralife.com/" },
  { key: "ds2", title: "Dark Souls II", cover: "dark-souls-2" },
  { key: "ds3", title: "Dark Souls III", cover: "dark-souls-3", stats: true },
];

/** Item types as stored in the data files. */
export const TYPES = ["head", "chest", "hands", "legs", "weapons", "shields"] as const;
export type ItemType = (typeof TYPES)[number];

export const ARMOUR_TYPES: readonly ItemType[] = ["head", "chest", "hands", "legs"];

export type SlotId = "head" | "chest" | "hands" | "legs" | "main" | "off";

export interface Slot {
  id: SlotId;
  label: string;
  /** Types the slot takes; the first is its natural type. */
  accepts: readonly [ItemType, ...ItemType[]];
}

/** Outfit slots. Weapons and shields can go in either hand. */
export const SLOTS: readonly Slot[] = [
  { id: "head", label: "Head", accepts: ["head"] },
  { id: "chest", label: "Chest", accepts: ["chest"] },
  { id: "hands", label: "Hands", accepts: ["hands"] },
  { id: "legs", label: "Legs", accepts: ["legs"] },
  { id: "main", label: "Main hand", accepts: ["weapons", "shields"] },
  { id: "off", label: "Off hand", accepts: ["shields", "weapons"] },
];

export const SLOT_IDS: readonly SlotId[] = SLOTS.map((slot) => slot.id);

export function isGameKey(value: unknown): value is GameKey {
  return GAMES.some((game) => game.key === value);
}

export function getGame(key: string): Game | null {
  return GAMES.find((game) => game.key === key) ?? null;
}

export function getSlot(id: SlotId): Slot {
  const slot = SLOTS.find((entry) => entry.id === id);
  if (!slot) throw new Error(`Unknown slot: ${id}`);
  return slot;
}

export function typeLabel(type: ItemType, game?: Game | null): string {
  const labels: Record<ItemType, string> = {
    head: "Head",
    chest: "Chest",
    hands: "Hands",
    legs: "Legs",
    weapons: "Weapons",
    shields: game?.offhand ?? "Shields",
  };
  return labels[type];
}
