/**
 * Dressing-room state for one game: the catalog and stores, plus what the
 * wardrobe is showing (filters, the body part being dressed, a hovered
 * preview, the open details window). Filters live in the URL.
 */
import { createContext, use, useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import {
  SLOTS,
  Stylist,
  TYPES,
  armourSets,
  getGame,
  getSlot,
  itemKey,
  loadStats,
  normalizeHex,
  store,
  toRef,
  type ArmourSet,
  type Catalog,
  type Game,
  type GameKey,
  type Item,
  type ItemType,
  type Outfit,
  type OutfitStore,
  type OwnedStore,
  type PresetStore,
  type SlotId,
  type Stats,
} from "../../core";
import { outfitStore, ownedStore, presetStore, useStore } from "../../app/hooks";
import { toast, toastUndo } from "../../ui/toast";

/* ---------- Preferences ---------- */

export interface Prefs {
  /** How much secondary colours count, 0–1. */
  weight: number;
  /** Largest colour distance shown, 4–30. */
  tolerance: number;
  /** Minimum card width, px. */
  size: number;
}

export const DEFAULT_PREFS: Prefs = { weight: 0.5, tolerance: 12, size: 160 };

function readPrefs(): Prefs {
  const stored = store.get<Partial<Prefs>>("browse-prefs", {});
  const prefs = { ...DEFAULT_PREFS, ...stored };
  prefs.tolerance = Math.min(30, Math.max(4, Number(prefs.tolerance) || DEFAULT_PREFS.tolerance));
  prefs.weight = Math.min(1, Math.max(0, Number(prefs.weight)));
  prefs.size = Math.min(240, Math.max(110, Number(prefs.size) || DEFAULT_PREFS.size));
  return prefs;
}

/* ---------- View state ---------- */

export type Sort = "az" | "match";
export type Shelf = "sets" | "saved";

export interface ViewState {
  query: string;
  colour: string | null;
  /** The open tab: one type, or null for All. */
  type: ItemType | null;
  /** A shelf of whole looks instead of pieces: armour sets, or the looks you saved. */
  shelf: Shelf | null;
  ownedOnly: boolean;
  /** The body part being dressed: a tap wears pieces there. */
  target: SlotId | null;
  sort: Sort;
  /** A piece tried on by resting the pointer on it (desktop). */
  preview: { item: Item; slot: SlotId } | null;
  /** The piece whose details are open, and the slot it's worn in, if any. */
  details: { key: string; slot: SlotId | null } | null;
  /** Phones: the outfit sheet. */
  sheet: boolean;
  presenting: boolean;
  /** Bumped when a body part is picked, so the wardrobe scrolls its pieces into view. */
  reveal: number;
}

type Action =
  | { type: "query"; value: string }
  | { type: "colour"; value: string | null }
  | { type: "tab"; value: ItemType | null }
  | { type: "shelf"; value: Shelf }
  | { type: "showSaved" }
  | { type: "ownedOnly" }
  | { type: "slot"; value: SlotId }
  | { type: "sort"; value: Sort }
  | { type: "preview"; value: ViewState["preview"] }
  | { type: "details"; value: ViewState["details"] }
  | { type: "sheet"; value: boolean }
  | { type: "present"; value: boolean }
  | { type: "reset" };

/** A tab of one type means that body part is being dressed. Hands keep their side. */
function targetFor(type: ItemType | null, shelf: Shelf | null, previous: SlotId | null): SlotId | null {
  if (shelf || !type) return null;
  if (type === "weapons") return previous === "off" ? "off" : "main";
  if (type === "shields") return previous === "main" ? "main" : "off";
  return type;
}

function withTarget(state: ViewState): ViewState {
  const target = targetFor(state.type, state.shelf, state.target);
  return { ...state, target, sort: target ? state.sort : "az" };
}

function reducer(state: ViewState, action: Action): ViewState {
  switch (action.type) {
    case "query":
      return { ...state, query: action.value };
    case "colour":
      return { ...state, colour: action.value };
    case "tab": {
      // Tabs pick one category; tapping the open one goes back to All.
      const type = action.value && state.type === action.value && !state.shelf ? null : action.value;
      return withTarget({ ...state, shelf: null, type });
    }
    case "shelf":
      return withTarget({ ...state, shelf: state.shelf === action.value ? null : action.value, type: null });
    case "showSaved":
      return withTarget({ ...state, shelf: "saved", type: null, sheet: false, reveal: state.reveal + 1 });
    case "ownedOnly":
      return { ...state, ownedOnly: !state.ownedOnly };
    case "slot": {
      const slot = getSlot(action.value);
      return { ...state, shelf: null, type: slot.accepts[0] ?? null, target: slot.id, reveal: state.reveal + 1 };
    }
    case "sort":
      return { ...state, sort: action.value };
    case "preview":
      return { ...state, preview: action.value };
    case "details":
      return { ...state, details: action.value };
    case "sheet":
      return { ...state, sheet: action.value };
    case "present":
      return { ...state, presenting: action.value, sheet: false };
    case "reset":
      return withTarget({ ...state, query: "", colour: null, type: null, shelf: null });
  }
}

/** Filters from the URL: ?q=name&c=8c2f2a&t=chest&view=sets|saved */
function readUrl(): ViewState {
  const params = new URLSearchParams(location.search);
  const t = params.get("t")?.split(",")[0];
  const type = TYPES.find((entry) => entry === t) ?? null;
  const view = params.get("view");
  const shelf: Shelf | null = view === "sets" || view === "saved" ? view : null;
  return withTarget({
    query: params.get("q") ?? "",
    colour: normalizeHex(params.get("c") ?? "") ?? null,
    type: shelf ? null : type,
    shelf,
    ownedOnly: false,
    target: null,
    sort: "az",
    preview: null,
    details: null,
    sheet: false,
    presenting: false,
    reveal: 0,
  });
}

function writeUrl(state: ViewState) {
  const params = new URLSearchParams(location.search);
  for (const key of ["q", "c", "t", "view"]) params.delete(key);
  if (state.query) params.set("q", state.query);
  if (state.colour) params.set("c", state.colour.slice(1));
  if (state.type) params.set("t", state.type);
  if (state.shelf) params.set("view", state.shelf);
  const query = params.toString();
  const next = `${location.pathname}${query ? `?${query}` : ""}${location.hash}`;
  if (next !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, "", next);
}

/* ---------- Context ---------- */

export interface Room {
  gameKey: GameKey;
  game: Game;
  catalog: Catalog;
  stats: Stats | null;
  outfit: OutfitStore;
  owned: OwnedStore;
  presets: PresetStore;
  view: ViewState;
  prefs: Prefs;
  setPref: <K extends keyof Prefs>(key: K, value: Prefs[K]) => void;
  resetPrefs: () => void;
  /** The outfit name as typed (empty when unnamed). */
  name: string;
  setName: (value: string) => void;
  /** Whether Shuffle and Complete only use owned pieces. */
  stylistOwned: boolean;
  setStylistOwned: (value: boolean) => void;

  setQuery: (value: string) => void;
  setColour: (value: string | null) => void;
  setTab: (value: ItemType | null) => void;
  /** Open a shelf, or close it if it's open. */
  toggleShelf: (shelf: Shelf) => void;
  /** Open the saved looks and bring the wardrobe into view. */
  showSaved: () => void;
  toggleOwnedFilter: () => void;
  setSort: (value: Sort) => void;
  resetFilters: () => void;
  /** Choose a body part (rail or figure): its pieces show, and a worn piece opens its details. */
  pickSlot: (slot: SlotId) => void;
  setPreview: (item: Item | null) => void;
  openDetails: (item: Item, slot?: SlotId | null) => void;
  closeDetails: () => void;
  setSheet: (open: boolean) => void;
  setPresenting: (on: boolean) => void;

  toggleEquip: (item: Item) => void;
  wearSet: (set: ArmourSet) => void;
  toggleSetOwned: (set: ArmourSet) => void;
  shuffle: (options?: { quiet?: boolean }) => void;
  complete: () => void;
}

const RoomContext = createContext<Room | null>(null);

export function useRoom(): Room {
  const room = use(RoomContext);
  if (!room) throw new Error("useRoom outside <RoomProvider>");
  return room;
}

export function RoomProvider({ gameKey, catalog, children }: { gameKey: GameKey; catalog: Catalog; children: ReactNode }) {
  const game = getGame(gameKey)!;
  const outfit = outfitStore(gameKey);
  const owned = ownedStore(gameKey);
  const presets = presetStore(gameKey);
  const [view, dispatch] = useReducer(reducer, undefined, readUrl);
  const [prefs, setPrefs] = useState(readPrefs);
  const [name, setNameState] = useState(() => outfit.getName());
  const [stats, setStats] = useState<Stats | null>(null);
  const [stylistOwned, setStylistOwnedState] = useState(() => Boolean(store.get(`${gameKey}:stylist-owned`, false)));
  useStore(owned);

  useEffect(() => {
    let live = true;
    loadStats(gameKey).then((data) => live && setStats(data));
    return () => {
      live = false;
    };
  }, [gameKey]);

  // Filters go to the URL a moment after they settle.
  useEffect(() => {
    const timer = setTimeout(() => writeUrl(view), 250);
    return () => clearTimeout(timer);
  }, [view]);

  const viewRef = useRef(view);
  viewRef.current = view;

  const setName = useCallback(
    (value: string) => {
      setNameState(value);
      outfit.setName(value);
    },
    [outfit],
  );

  const setPref = useCallback(<K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    setPrefs((current) => {
      const next = { ...current, [key]: value };
      store.set("browse-prefs", next);
      return next;
    });
  }, []);

  const pool = useCallback(
    () => (stylistOwned ? catalog.items.filter((item) => owned.has(item)) : catalog.items),
    [catalog, owned, stylistOwned],
  );

  const room = useMemo<Room>(() => {
    const slotOf = (item: Item) => {
      const entry = Object.entries(outfit.getSnapshot().outfit).find(([, worn]) => itemKey(worn) === itemKey(item));
      return (entry?.[0] as SlotId | undefined) ?? null;
    };
    const targetSlotFor = (item: Item) => {
      const target = viewRef.current.target;
      return target && getSlot(target).accepts.includes(item.type) ? target : null;
    };

    return {
      gameKey,
      game,
      catalog,
      stats,
      outfit,
      owned,
      presets,
      view,
      prefs,
      setPref,
      resetPrefs: () => {
        store.set("browse-prefs", DEFAULT_PREFS);
        setPrefs(DEFAULT_PREFS);
      },
      name,
      setName,
      stylistOwned,
      setStylistOwned: (value) => {
        store.set(`${gameKey}:stylist-owned`, value);
        setStylistOwnedState(value);
        if (value && owned.getSnapshot().size === 0) toast("Mark pieces as owned first");
      },

      setQuery: (value) => dispatch({ type: "query", value }),
      setColour: (value) => dispatch({ type: "colour", value: value ? normalizeHex(value) : null }),
      setTab: (value) => dispatch({ type: "tab", value }),
      toggleShelf: (value) => dispatch({ type: "shelf", value }),
      showSaved: () => dispatch({ type: "showSaved" }),
      toggleOwnedFilter: () => {
        if (!viewRef.current.ownedOnly && owned.getSnapshot().size === 0) toast("Mark pieces you own from their details");
        dispatch({ type: "ownedOnly" });
      },
      setSort: (value) => dispatch({ type: "sort", value }),
      resetFilters: () => dispatch({ type: "reset" }),
      pickSlot: (slot) => {
        dispatch({ type: "slot", value: slot });
        const worn = outfit.getSnapshot().outfit[slot];
        const item = worn && catalog.byKey.get(itemKey(worn));
        if (item) dispatch({ type: "details", value: { key: itemKey(item), slot } });
      },
      setPreview: (item) => {
        if (!item) {
          if (viewRef.current.preview) dispatch({ type: "preview", value: null });
          return;
        }
        if (outfit.has(item)) return dispatch({ type: "preview", value: null });
        const slot = targetSlotFor(item) ?? outfit.slotFor(item);
        if (!slot) return;
        const current = viewRef.current.preview;
        if (current && current.item === item && current.slot === slot) return;
        dispatch({ type: "preview", value: { item, slot } });
      },
      openDetails: (item, slot) =>
        dispatch({ type: "details", value: { key: itemKey(item), slot: slot === undefined ? slotOf(item) : slot } }),
      closeDetails: () => dispatch({ type: "details", value: null }),
      setSheet: (open) => dispatch({ type: "sheet", value: open }),
      setPresenting: (on) => dispatch({ type: "present", value: on }),

      toggleEquip: (item) => {
        dispatch({ type: "preview", value: null });
        const worn = slotOf(item);
        if (worn) outfit.remove(worn);
        else outfit.equip(item, targetSlotFor(item) ?? undefined);
      },
      wearSet: (set) => {
        const next: Outfit = { ...outfit.getSnapshot().outfit };
        for (const type of ["head", "chest", "hands", "legs"] as const) {
          const piece = set.pieces[type];
          if (piece) next[type] = toRef(piece);
          else delete next[type];
        }
        outfit.replace(next);
        toastUndo(`${set.name} set`, () => outfit.undo());
      },
      toggleSetOwned: (set) => {
        const all = set.list.every((item) => owned.has(item));
        for (const item of set.list) if (owned.has(item) === all) owned.toggle(item);
        toast(all ? `${set.name} set unmarked` : `${set.name} set owned`);
      },
      shuffle: (options = {}) => {
        const items = pool();
        if (!items.length) return toast("No owned pieces yet");
        const before = outfit.getSnapshot();
        const empty = Object.keys(before.outfit).length === 0;
        const anyLocked = SLOTS.some((slot) => before.locks.has(slot.id) && before.outfit[slot.id]);
        outfit.replace(Stylist.shuffle(items, before.outfit, catalog.byKey, (id) => before.locks.has(id)));
        // A new look gets a new name, unless some of it was kept.
        if (!anyLocked && outfit.getName()) setName("");
        if (!options.quiet) toastUndo(empty ? "A new look" : "Shuffled", () => outfit.undo());
      },
      complete: () => {
        const before = Object.keys(outfit.getSnapshot().outfit).length;
        const next = Stylist.complete(pool(), outfit.getSnapshot().outfit, catalog.byKey);
        if (!next) return;
        outfit.replace(next);
        const added = Object.keys(outfit.getSnapshot().outfit).length - before;
        toastUndo(added ? `${added} ${added === 1 ? "piece" : "pieces"} added` : "Nothing to add", () => outfit.undo());
      },
    };
  }, [gameKey, game, catalog, stats, outfit, owned, presets, view, prefs, setPref, name, setName, stylistOwned, pool]);

  return <RoomContext value={room}>{children}</RoomContext>;
}

/** Sets for this catalog (cached by the core). */
export function useSets(): ArmourSet[] {
  const { catalog } = useRoom();
  return armourSets(catalog.items);
}

/** Scroll back up to the wardrobe's search and filters, if they're above the fold. */
export function scrollToWardrobe() {
  const main = document.querySelector("main.browse");
  if (!main) return;
  const top = main.getBoundingClientRect().top + window.scrollY - 8;
  if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

export const isMobile = () => window.matchMedia("(max-width: 959px)").matches;
