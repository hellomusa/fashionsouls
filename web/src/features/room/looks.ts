/** Saved looks: comparing outfits, saving one, and how long ago it was kept. */
import { SLOTS, itemKey, type Outfit } from "../../core";
import { toast } from "../../ui/toast";
import type { Room } from "./state";

/** The pieces of an outfit, slot by slot, as one comparable string. */
export const pieceKeys = (outfit: Outfit) => SLOTS.map((slot) => (outfit[slot.id] ? itemKey(outfit[slot.id]!) : "")).join("/");

/**
 * Keep the outfit in the saved looks. A look with the same name is updated
 * rather than duplicated. The toast offers a way to the Saved tab.
 */
export function saveLook(room: Room, outfit: Outfit, name: string) {
  const view = room.view.shelf === "saved" ? undefined : { label: "View", run: room.showSaved };
  const existing = room.presets.getSnapshot().find((preset) => preset.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    room.presets.update(existing.id, { outfit });
    return toast(`Updated ${existing.name}`, view);
  }
  const preset = room.presets.add(name, outfit);
  if (!room.name.trim()) room.setName(preset.name);
  toast("Saved to your looks", view);
}

export function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "just now";
  if (diff < hour) return `${Math.floor(diff / minute)} min ago`;
  if (diff < day) return `${Math.floor(diff / hour)} h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} d ago`;
  return new Date(timestamp).toLocaleDateString();
}
