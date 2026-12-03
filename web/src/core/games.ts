/** Site-wide configuration: brand, games, item types and outfit slots. */

export const BRAND = {
  name: "Fashion Souls",
  tagline: "Colour-matched armour for Elden Ring, Dark Souls and Bloodborne",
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
  /** One line for the page description and link previews. */
  blurb: string;
}

export const GAMES: readonly Game[] = [
  {
    key: "eldenring",
    title: "Elden Ring",
    cover: "elden-ring",
    stats: true,
    blurb: "Dress your Tarnished in any armour and weapon, from Limgrave to the Haligtree.",
  },
  {
    key: "bloodborne",
    title: "Bloodborne",
    cover: "bloodborne",
    offhand: "Firearms",
    blurb: "Put together a hunter's look, attire, trick weapons and firearms included.",
  },
  {
    key: "demonssouls",
    title: "Demon's Souls",
    cover: "demons-souls",
    wiki: "https://demonssouls.wiki.fextralife.com/",
    blurb: "Dress for your journey through Boletaria in any armour and weapon.",
  },
  {
    key: "ds1",
    title: "Dark Souls Remastered",
    short: "Dark Souls",
    cover: "dark-souls",
    wiki: "https://darksouls.wiki.fextralife.com/",
    blurb: "Dress your Chosen Undead in any armour and weapon from Lordran.",
  },
  {
    key: "ds2",
    title: "Dark Souls II",
    cover: "dark-souls-2",
    blurb: "Dress your Bearer of the Curse in any armour and weapon from Drangleic.",
  },
  {
    key: "ds3",
    title: "Dark Souls III",
    cover: "dark-souls-3",
    stats: true,
    blurb: "Dress your Ashen One in any armour and weapon from Lothric.",
  },
];

/**
 * Pieces per game, for menus and the home page before any data loads.
 * data.test.ts fails if these drift from the data files.
 */
export const PIECE_COUNTS: Record<GameKey, number> = {
  eldenring: 1181,
  bloodborne: 180,
  demonssouls: 211,
  ds1: 443,
  ds2: 662,
  ds3: 640,
};

export const TOTAL_PIECES = Object.values(PIECE_COUNTS).reduce((sum, n) => sum + n, 0);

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
