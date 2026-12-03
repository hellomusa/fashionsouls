/**
 * Share links. A look travels in the URL as readable names, one parameter per
 * slot: ?head=Alva+Helm&chest=Alva+Armor&name=Wandering+Alva. Names survive
 * data changes better than indexes, and the link stays legible when pasted.
 */
import { SLOTS } from "./games";
import { toRef, type Item } from "./catalog";
import type { Outfit } from "./outfit";

const NAME_LIMIT = 60;

/** Query string (without "?") encoding an outfit and optional name. */
export function shareQuery(outfit: Outfit, name?: string): string {
  const params = new URLSearchParams();
  for (const slot of SLOTS) {
    const entry = outfit[slot.id];
    if (entry) params.set(slot.id, entry.name);
  }
  if (name) params.set("name", name);
  return params.toString();
}

export interface SharedLook {
  outfit: Outfit;
  name: string;
  /** Pieces named in the link that weren't found in the data. */
  missing: number;
}

/** Read a shared look from a query string; null if it holds none. */
export function readSharedLook(items: readonly Item[], search: string): SharedLook | null {
  const params = new URLSearchParams(search);
  if (!SLOTS.some((slot) => params.has(slot.id))) return null;
  const outfit: Outfit = {};
  let missing = 0;
  for (const slot of SLOTS) {
    const wanted = params.get(slot.id);
    if (!wanted) continue;
    const fits = (item: Item) => slot.accepts.includes(item.type);
    const lower = wanted.toLowerCase();
    const item =
      items.find((i) => i.name === wanted && fits(i)) ?? items.find((i) => i.name.toLowerCase() === lower && fits(i));
    if (item) outfit[slot.id] = toRef(item);
    else missing++;
  }
  return { outfit, name: (params.get("name") ?? "").slice(0, NAME_LIMIT), missing };
}

export type ShareResult = "shared" | "cancelled" | "copied" | "prompted";

/** Share via the system sheet on touch devices, else copy to the clipboard. */
export async function shareLink(url: string, title: string): Promise<ShareResult> {
  if (typeof navigator.share === "function" && matchMedia("(hover: none)").matches) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    window.prompt("Copy this link", url);
    return "prompted";
  }
}
