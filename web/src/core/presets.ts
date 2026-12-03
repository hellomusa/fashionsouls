/** Saved looks, per game. */
import type { GameKey } from "./games";
import { sanitizeOutfit, type Outfit } from "./outfit";
import { store as defaultStore, type KeyValueStore } from "./storage";

export interface Preset {
  id: string;
  name: string;
  outfit: Outfit;
  updated: number;
}

export interface PresetStore {
  getSnapshot(): readonly Preset[];
  subscribe(listener: () => void): () => void;
  add(name: string, outfit: Outfit): Preset;
  update(id: string, changes: Partial<Pick<Preset, "name" | "outfit">>): void;
  remove(id: string): void;
}

const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function createPresetStore(gameKey: GameKey, kv: KeyValueStore = defaultStore): PresetStore {
  const key = `${gameKey}:presets`;
  const stored = kv.get<unknown>(key, []);
  let presets: readonly Preset[] = (Array.isArray(stored) ? stored : [])
    .filter((p): p is Preset => !!p && typeof p === "object" && typeof (p as Preset).id === "string")
    .map((p) => ({ ...p, name: String(p.name ?? ""), outfit: sanitizeOutfit(p.outfit) }));
  const listeners = new Set<() => void>();

  function save(next: readonly Preset[]) {
    presets = next;
    kv.set(key, presets);
    listeners.forEach((fn) => fn());
  }

  return {
    getSnapshot: () => presets,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add(name, outfit) {
      const preset: Preset = {
        id: newId(),
        name: name || `Outfit ${presets.length + 1}`,
        outfit: sanitizeOutfit(outfit),
        updated: Date.now(),
      };
      save([preset, ...presets]);
      return preset;
    },
    update(id, changes) {
      save(
        presets.map((preset) =>
          preset.id === id
            ? {
                ...preset,
                ...changes,
                outfit: changes.outfit ? sanitizeOutfit(changes.outfit) : preset.outfit,
                updated: Date.now(),
              }
            : preset,
        ),
      );
    },
    remove: (id) => save(presets.filter((preset) => preset.id !== id)),
  };
}
