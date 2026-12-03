/** Stable, palette-based outfit names such as "The Gilded Wanderer". */
import type { GameKey, SlotId } from "./games";
import { colourWords } from "./colour";
import { itemKey, type Item } from "./catalog";
import type { Outfit } from "./outfit";

const NOUNS = ["Wanderer", "Knight", "Pilgrim", "Sentinel", "Herald", "Duelist", "Warden", "Exile", "Vagrant", "Champion", "Penitent", "Sellsword"];
const GAME_NOUNS: Partial<Record<GameKey, readonly string[]>> = {
  eldenring: ["Tarnished", "Knight", "Sorcerer"],
  bloodborne: ["Hunter", "Hunter", "Vileblood"],
  ds3: ["Ashen One", "Unkindled"],
  ds1: ["Undead", "Chosen Undead"],
  ds2: ["Bearer", "Drangleic Knight"],
  demonssouls: ["Slayer", "Boletarian"],
};
const LEAD_ORDER: readonly SlotId[] = ["chest", "legs", "head", "hands", "main", "off"];

/** 32-bit FNV-1a. */
export function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function suggestName(outfit: Outfit, byKey: ReadonlyMap<string, Item>, gameKey: GameKey): string {
  const lead = LEAD_ORDER.map((id) => {
    const entry = outfit[id];
    return entry && byKey.get(itemKey(entry));
  }).find((item): item is Item => !!item);
  if (!lead) return "";
  const seed = hashString(Object.values(outfit).map((entry) => entry.name).sort().join("|"));
  const adjectives = colourWords(lead.primaryColor);
  const gameNouns = GAME_NOUNS[gameKey];
  const nouns = seed % 3 === 0 && gameNouns ? gameNouns : NOUNS;
  const adjective = (adjectives[seed % adjectives.length] ?? "").replace("-", " ");
  const noun = nouns[(seed >>> 8) % nouns.length] ?? "";
  return `The ${adjective} ${noun}`;
}
