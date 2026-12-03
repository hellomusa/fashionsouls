/**
 * Outfit state per game: worn pieces, locks, undo history, persisted to storage.
 * Stores follow the subscribe/getSnapshot shape so React can read them with
 * useSyncExternalStore.
 */
import { SLOTS, SLOT_IDS, type GameKey, type SlotId } from "./games";
import { itemKey, toRef, type ItemRef } from "./catalog";
import { store as defaultStore, type KeyValueStore } from "./storage";

export type Outfit = Partial<Record<SlotId, ItemRef>>;

const HISTORY_LIMIT = 60;
const NAME_LIMIT = 60;

/** Keep only well-formed entries in known slots. Accepts anything (storage, URLs, old versions). */
export function sanitizeOutfit(raw: unknown): Outfit {
  const outfit: Outfit = {};
  if (!raw || typeof raw !== "object") return outfit;
  for (const id of SLOT_IDS) {
    const entry = (raw as Record<string, unknown>)[id];
    if (entry && typeof entry === "object") {
      const { name, image, type } = entry as Record<string, unknown>;
      if (typeof name === "string" && typeof image === "string") {
        outfit[id] = { name, image, type: type as ItemRef["type"] };
      }
    }
  }
  return outfit;
}

function sameOutfit(a: Outfit, b: Outfit): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface OutfitSnapshot {
  outfit: Outfit;
  locks: ReadonlySet<SlotId>;
  canUndo: boolean;
}

export interface OutfitStore {
  getSnapshot(): OutfitSnapshot;
  subscribe(listener: () => void): () => void;
  /** Best slot for an item: its natural slot, else the other hand if that one's free. */
  slotFor(item: ItemRef): SlotId | null;
  equip(item: ItemRef, slotId?: SlotId): SlotId | null;
  remove(slotId: SlotId): void;
  clear(): void;
  replace(next: unknown): void;
  has(item: Pick<ItemRef, "name" | "image">): boolean;
  undo(): boolean;
  toggleLock(slotId: SlotId): boolean;
  getName(): string;
  setName(value: string): void;
}

export function createOutfitStore(gameKey: GameKey, kv: KeyValueStore = defaultStore): OutfitStore {
  const key = `${gameKey}:outfit`;
  const nameKey = `${gameKey}:outfit-name`;
  const lockKey = `${gameKey}:locks`;
  const listeners = new Set<() => void>();
  const history: Outfit[] = [];

  let outfit = sanitizeOutfit(kv.get(key, {}));
  const storedLocks = kv.get<unknown>(lockKey, []);
  let locks: ReadonlySet<SlotId> = new Set(
    (Array.isArray(storedLocks) ? storedLocks : []).filter((id): id is SlotId => SLOT_IDS.includes(id)),
  );
  let snapshot: OutfitSnapshot = { outfit, locks, canUndo: false };

  function emit() {
    snapshot = { outfit, locks, canUndo: history.length > 0 };
    listeners.forEach((fn) => fn());
  }

  function commit(next: Outfit) {
    if (sameOutfit(next, outfit)) return;
    history.push(outfit);
    if (history.length > HISTORY_LIMIT) history.shift();
    outfit = next;
    kv.set(key, outfit);
    emit();
  }

  const api: OutfitStore = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    slotFor(item) {
      const candidates = SLOTS.filter((slot) => slot.accepts.includes(item.type));
      const preferred = candidates.find((slot) => slot.accepts[0] === item.type) ?? candidates[0];
      if (!preferred) return null;
      if (!outfit[preferred.id]) return preferred.id;
      return (candidates.find((slot) => !outfit[slot.id]) ?? preferred).id;
    },
    equip(item, slotId) {
      const target = slotId ?? api.slotFor(item);
      if (!target) return null;
      commit({ ...outfit, [target]: toRef(item) });
      return target;
    },
    remove(slotId) {
      if (!outfit[slotId]) return;
      const next = { ...outfit };
      delete next[slotId];
      commit(next);
    },
    clear: () => commit({}),
    replace: (next) => commit(sanitizeOutfit(next)),
    has(item) {
      const wanted = itemKey(item);
      return Object.values(outfit).some((entry) => itemKey(entry) === wanted);
    },
    undo() {
      const previous = history.pop();
      if (!previous) return false;
      outfit = previous;
      kv.set(key, outfit);
      emit();
      return true;
    },
    toggleLock(slotId) {
      const next = new Set(locks);
      if (next.has(slotId)) next.delete(slotId);
      else next.add(slotId);
      locks = next;
      kv.set(lockKey, [...locks]);
      emit();
      return locks.has(slotId);
    },
    getName: () => kv.get(nameKey, ""),
    setName: (value) => kv.set(nameKey, String(value ?? "").slice(0, NAME_LIMIT)),
  };
  return api;
}
