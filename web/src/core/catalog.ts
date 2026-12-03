/** Item data: schema, loading and URLs. */
import { z } from "zod";
import { getGame, TYPES, type GameKey } from "./games";
import { isHex } from "./colour";

const hex = z.string().refine(isHex, "expected #rrggbb");

/** One entry of pages/<game>/typed_items_for_web.json, as stored. */
export const RawItemSchema = z.object({
  name: z.string().min(1),
  image: z.string().min(1),
  type: z.enum(TYPES),
  primaryColor: hex,
  secondaryColors: z.array(z.string()).default([]),
  link: z.string().url().optional(),
});
export type RawItem = z.infer<typeof RawItemSchema>;

export interface Item {
  id: number;
  name: string;
  image: string;
  type: RawItem["type"];
  primaryColor: string;
  secondaryColors: string[];
  link: string | null;
}

/** The fields an outfit keeps for a worn piece. */
export interface ItemRef {
  name: string;
  image: string;
  type: Item["type"];
}

/** Stable identity for an item across data changes. */
export const itemKey = (item: Pick<ItemRef, "name" | "image">): string => `${item.name}|${item.image}`;

export const toRef = (item: ItemRef): ItemRef => ({ name: item.name, image: item.image, type: item.type });

export interface Catalog {
  items: Item[];
  byKey: Map<string, Item>;
  /** Entries dropped because they failed validation. */
  rejected: number;
}

/** Validate raw JSON into a catalog. Bad entries are dropped, not fatal, matching the old site. */
export function parseCatalog(gameKey: GameKey, raw: unknown): Catalog {
  if (!Array.isArray(raw)) throw new Error("Item data is not a list");
  const items: Item[] = [];
  let rejected = 0;
  for (const entry of raw) {
    const parsed = RawItemSchema.safeParse(entry);
    if (!parsed.success) {
      rejected++;
      continue;
    }
    const item = parsed.data;
    items.push({
      id: items.length,
      name: item.name,
      image: item.image,
      type: item.type,
      primaryColor: item.primaryColor.toLowerCase(),
      secondaryColors: item.secondaryColors.filter(isHex).map((c) => c.toLowerCase()),
      link: item.link ?? wikiUrl(gameKey, item.name),
    });
  }
  return { items, byKey: new Map(items.map((item) => [itemKey(item), item])), rejected };
}

/** Base URL the site is served from, e.g. "/fashionsouls/". */
const BASE = import.meta.env?.BASE_URL ?? "/";

export function dataUrl(gameKey: GameKey, file: string): string {
  return `${BASE}pages/${gameKey}/${file}`;
}

/** Icon URL. `hd` gives the 400 px version used by the figure and detail views. */
export function iconUrl(gameKey: GameKey, item: Pick<ItemRef, "image">, options: { hd?: boolean } = {}): string {
  const folder = options.hd ? "hd" : "icons";
  return dataUrl(gameKey, `${folder}/${item.image.split("/").map(encodeURIComponent).join("/")}`);
}

/**
 * Wiki page for games whose data has no links. Pages are named "Item+Name";
 * variants such as "(Altered)" share the base item's page.
 */
export function wikiUrl(gameKey: GameKey, name: string): string | null {
  const wiki = getGame(gameKey)?.wiki;
  if (!wiki) return null;
  const base = name.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return wiki + encodeURIComponent(base).replace(/%20/g, "+").replace(/'/g, "%27");
}

/** Short name of the site a wiki link points to. */
export function wikiName(link: string | null | undefined): string {
  if (!link) return "";
  if (link.includes("fextralife")) return "Fextralife";
  if (link.includes("fandom")) return "Fandom";
  return "the wiki";
}

const catalogs = new Map<GameKey, Promise<Catalog>>();

export function loadCatalog(gameKey: GameKey, fetcher: typeof fetch = fetch): Promise<Catalog> {
  let promise = catalogs.get(gameKey);
  if (!promise) {
    promise = fetcher(dataUrl(gameKey, "typed_items_for_web.json"))
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load items (${response.status})`);
        return response.json() as Promise<unknown>;
      })
      .then((raw) => parseCatalog(gameKey, raw));
    promise.catch(() => catalogs.delete(gameKey)); // let a later call retry
    catalogs.set(gameKey, promise);
  }
  return promise;
}
