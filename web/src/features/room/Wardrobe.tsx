import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import {
  SLOTS,
  TYPES,
  armourSets,
  getSlot,
  hexToLab,
  iconUrl,
  itemDistance,
  itemKey,
  matchPercent,
  normalizeHex,
  searchItems,
  typeLabel,
  Stylist,
  type ArmourSet,
  type GameKey,
  type Item,
  type ItemType,
  type Preset,
} from "../../core";
import { useStore } from "../../app/hooks";
import { Ico, Icon } from "../../ui/Icon";
import { closeMenu } from "../../ui/menus";
import { SavedLooks } from "./SavedLooks";
import { isMobile, useRoom } from "./state";

/** Heraldic tinctures, plus a couple of neutrals that suit the games. */
const TINCTURES = [
  { name: "Or", hex: "#c9a23a" },
  { name: "Argent", hex: "#d6d4ce" },
  { name: "Gules", hex: "#9b2a24" },
  { name: "Azure", hex: "#2d4f8e" },
  { name: "Vert", hex: "#3c6a3a" },
  { name: "Purpure", hex: "#693b73" },
  { name: "Sable", hex: "#1c1b1a" },
  { name: "Tenné", hex: "#ad5f2a" },
  { name: "Sanguine", hex: "#6c2420" },
  { name: "Murrey", hex: "#7a3550" },
  { name: "Bone", hex: "#c9bc9b" },
  { name: "Ash", hex: "#6c6965" },
];

/* Paint the first screenful at once and the rest over the next frames,
   so typing and tapping never wait on a thousand cards. */
const FIRST_CHUNK = 48;
const CHUNK = 160;

type Shown =
  | { kind: "items"; list: Item[]; match: Map<number, number> }
  | { kind: "sets"; list: (ArmourSet & { match?: number })[] }
  | { kind: "saved"; list: readonly Preset[] };

/** The searchable grid of pieces beside the stage. */
export function Wardrobe() {
  const room = useRoom();
  const { catalog, view, prefs } = room;
  const owned = useStore(room.owned);
  const { outfit } = useStore(room.outfit);
  const presets = useStore(room.presets);
  const deferred = useDeferredValue(view);

  // Pieces that go with what's worn elsewhere, for the "Goes with outfit" order.
  const matchColours = useMemo(() => {
    if (deferred.colour || deferred.sort !== "match" || !deferred.target) return null;
    const others = SLOTS.filter((slot) => slot.id !== deferred.target).map((slot) => slot.id);
    return Stylist.outfitColours(outfit, catalog.byKey, others);
  }, [deferred.colour, deferred.sort, deferred.target, outfit, catalog]);

  const query = (state: typeof deferred) => ({
    text: state.query,
    types: new Set<ItemType>(state.type ? [state.type] : []),
    colour: state.colour,
    secondaryWeight: prefs.weight,
    tolerance: prefs.tolerance,
  });

  const shown = useMemo<Shown>(() => {
    const text = deferred.query.trim().toLowerCase();
    if (deferred.shelf === "saved") {
      // Newest first, found by the look's name or any piece in it.
      const list = [...presets]
        .sort((a, b) => b.updated - a.updated)
        .filter(
          (preset) =>
            (!text ||
              preset.name.toLowerCase().includes(text) ||
              Object.values(preset.outfit).some((entry) => entry!.name.toLowerCase().includes(text))) &&
            (!deferred.ownedOnly || Object.values(preset.outfit).every((entry) => owned.has(itemKey(entry!)))),
        );
      return { kind: "saved", list };
    }
    if (deferred.shelf === "sets") {
      let sets: (ArmourSet & { match?: number })[] = armourSets(catalog.items).filter(
        (set) =>
          (!text || set.name.toLowerCase().includes(text) || set.list.some((item) => item.name.toLowerCase().includes(text))) &&
          (!deferred.ownedOnly || set.list.every((item) => owned.has(itemKey(item)))),
      );
      if (deferred.colour) {
        // A set matches by its average distance: the whole look, not one piece.
        const lab = hexToLab(deferred.colour);
        sets = sets
          .map((set) => ({ set, d: set.list.reduce((sum, item) => sum + itemDistance(lab, item, prefs.weight), 0) / set.list.length }))
          .filter((entry) => entry.d <= prefs.tolerance * 1.25)
          .sort((a, b) => a.d - b.d)
          .map((entry) => ({ ...entry.set, match: matchPercent(entry.d) }));
      }
      return { kind: "sets", list: sets };
    }

    const pool = deferred.ownedOnly ? catalog.items.filter((item) => owned.has(itemKey(item))) : catalog.items;
    const match = new Map<number, number>();
    if (matchColours?.length) {
      // Closest to anything else worn, weighing main colours most.
      const labs = matchColours.map(hexToLab);
      const list = searchItems(pool, { ...query(deferred), colour: null })
        .map(({ item }) => ({ item, d: Math.min(...labs.map((lab) => itemDistance(lab, item, 0.35))) }))
        .sort((a, b) => a.d - b.d)
        .map((entry) => entry.item);
      return { kind: "items", list, match };
    }
    const hits = searchItems(pool, query(deferred));
    for (const hit of hits) if (hit.distance !== null) match.set(hit.item.id, matchPercent(hit.distance));
    const list = hits.map((hit) => hit.item);
    return { kind: "items", list, match };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deferred, catalog, owned, presets, prefs.weight, prefs.tolerance, matchColours]);

  const total = catalog.items.length;
  const count =
    shown.kind === "saved"
      ? `${shown.list.length} saved ${shown.list.length === 1 ? "look" : "looks"}`
      : shown.kind === "sets"
        ? `${shown.list.length} ${shown.list.length === 1 ? "set" : "sets"}`
        : view.colour
          ? `${shown.list.length.toLocaleString()} ${shown.list.length === 1 ? "match" : "matches"}`
          : shown.list.length !== total
            ? `${shown.list.length.toLocaleString()} of ${total.toLocaleString()} pieces`
            : `${total.toLocaleString()} pieces`;

  const chipsRef = useRef<HTMLDivElement>(null);
  useArrowKeys(shown.kind === "items" ? shown.list : null);

  // Picking a body part brings its pieces into view under the stage.
  useEffect(() => {
    if (!view.reveal) return;
    const row = chipsRef.current;
    if (!row) return;
    const rect = row.getBoundingClientRect();
    const stage = document.querySelector(".room-stage .stage-card");
    const header = document.querySelector<HTMLElement>(".site-header");
    const cover = isMobile() && stage ? stage.getBoundingClientRect().bottom : (header?.offsetHeight ?? 0);
    if (rect.top < cover || rect.top > window.innerHeight * 0.7) {
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - cover - 8), behavior: "smooth" });
    }
  }, [view.reveal]);

  return (
    <section className="browse-main" aria-labelledby="page-title">
      <header className="browse-head">
        <h1 id="page-title" className="page-title page-title--tool">
          {room.game.title}
        </h1>
        <p className="result-count" aria-live="polite">
          {count}
        </p>
      </header>
      <Toolbar />
      <Chips ref={chipsRef} />
      {view.target && (
        <div className="sort-row">
          <div className="segmented segmented--sm" role="group" aria-label="Order">
            <button type="button" aria-pressed={view.sort === "az"} onClick={() => room.setSort("az")}>
              A–Z
            </button>
            <button type="button" aria-pressed={view.sort === "match"} onClick={() => room.setSort("match")}>
              Goes with outfit
            </button>
          </div>
          <span className="muted hide-sm">
            <kbd>←</kbd> <kbd>→</kbd> flip through
          </span>
        </div>
      )}
      {shown.kind === "saved" ? <SavedLooks list={shown.list} /> : <Grid shown={shown} />}
    </section>
  );
}

/* ---------------- Toolbar ---------------- */

function Toolbar() {
  const room = useRoom();
  const [text, setText] = useState(room.view.query);
  const input = useRef<HTMLInputElement>(null);

  // Typing settles for a moment before the grid filters.
  useEffect(() => {
    const timer = setTimeout(() => room.setQuery(text), 80);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  // Filters cleared from elsewhere clear the box too.
  useEffect(() => {
    if (!room.view.query) setText("");
  }, [room.view.query]);

  // "/" jumps to search.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || isTyping()) return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const { colour } = room.view;
  return (
    <div className="toolbar" role="search">
      <div className="search-field">
        <Icon name="search" />
        <input
          ref={input}
          type="search"
          placeholder={room.view.shelf === "saved" ? "Search saved looks" : "Search by name"}
          autoComplete="off"
          spellCheck={false}
          aria-label={room.view.shelf === "saved" ? "Search saved looks" : "Search pieces by name"}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && text) {
              event.stopPropagation();
              setText("");
              room.setQuery("");
            }
          }}
        />
        <kbd className="hide-sm" aria-hidden="true">
          /
        </kbd>
      </div>
      <ColourMenu />
      {colour && (
        <button className="chip chip--colour" type="button" aria-label={`Clear colour ${colour.toUpperCase()}`} onClick={() => room.setColour(null)}>
          <span className="colour-dot" style={{ "--c": colour } as React.CSSProperties} />
          <span className="chip-text">{colour.toUpperCase()}</span>
          <Icon name="close" size={14} />
        </button>
      )}
      <details className="tune-menu" data-menu>
        <summary className="btn btn--quiet" aria-label="Card size">
          <Icon name="grid" />
          <span className="hide-sm">View</span>
        </summary>
        <div className="popover tune-popover">
          <div className="range">
            <div className="range-head">
              <label htmlFor="sizeRange">Card size</label>
              <output>{room.prefs.size <= 130 ? "Small" : room.prefs.size >= 200 ? "Large" : "Medium"}</output>
            </div>
            <input
              type="range"
              id="sizeRange"
              min={110}
              max={240}
              step={10}
              value={room.prefs.size}
              onChange={(event) => room.setPref("size", Number(event.target.value))}
            />
          </div>
        </div>
      </details>
    </div>
  );
}

function ColourMenu() {
  const room = useRoom();
  const { colour } = room.view;
  const menu = useRef<HTMLDetailsElement>(null);
  const hexInput = useRef<HTMLInputElement>(null);
  const [hex, setHex] = useState(colour?.toUpperCase() ?? "");
  const [invalid, setInvalid] = useState(false);
  const frame = useRef(0);

  useEffect(() => {
    if (document.activeElement !== hexInput.current) setHex(colour?.toUpperCase() ?? "");
  }, [colour]);

  const pick = (value: string, close = false) => {
    room.setColour(value);
    if (close && menu.current) closeMenu(menu.current);
  };

  return (
    <details
      className="colour-menu"
      data-menu
      ref={menu}
      onToggle={(event) => {
        if (event.currentTarget.open && !isMobile()) {
          hexInput.current?.focus();
          hexInput.current?.select();
        }
      }}
    >
      <summary className="btn btn--quiet colour-trigger" aria-label="Match by colour">
        <span className={`colour-dot${colour ? "" : " is-empty"}`} style={colour ? ({ "--c": colour } as React.CSSProperties) : undefined} />
        <span>Colour</span>
      </summary>
      <div className="popover colour-popover">
        <p className="popover-title">Match by colour</p>
        <div className="picker-row">
          <label className="native-picker" title="Open colour picker">
            <input
              type="color"
              value={colour ?? "#8c2f2a"}
              aria-label="Colour picker"
              onChange={(event) => {
                const value = event.target.value;
                cancelAnimationFrame(frame.current);
                frame.current = requestAnimationFrame(() => pick(value));
              }}
            />
          </label>
          <input
            ref={hexInput}
            type="text"
            className={`field hex-field${invalid ? " is-invalid" : ""}`}
            placeholder="#8C2F2A"
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            aria-label="Hex colour"
            value={hex}
            onChange={(event) => {
              setHex(event.target.value);
              const value = normalizeHex(event.target.value);
              if (value && event.target.value.replace("#", "").length === 6) pick(value);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              const value = normalizeHex(hex);
              if (value) pick(value, true);
              else {
                setInvalid(true);
                setTimeout(() => setInvalid(false), 600);
              }
            }}
          />
        </div>
        <p className="popover-sub">Quick picks</p>
        <div className="swatch-grid">
          {TINCTURES.map((tincture) => (
            <button
              key={tincture.hex}
              className={`swatch swatch--lg${colour === tincture.hex ? " is-active" : ""}`}
              type="button"
              style={{ "--c": tincture.hex } as React.CSSProperties}
              title={`${tincture.name} ${tincture.hex.toUpperCase()}`}
              aria-label={tincture.name}
              onClick={() => pick(tincture.hex, true)}
            />
          ))}
        </div>
        <details className="colour-advanced">
          <summary>Matching settings</summary>
          <div className="range">
            <div className="range-head">
              <label htmlFor="weightRange">Secondary colours</label>
              <output>{Math.round(room.prefs.weight * 100)}%</output>
            </div>
            <input
              type="range"
              id="weightRange"
              min={0}
              max={1}
              step={0.05}
              value={room.prefs.weight}
              onChange={(event) => room.setPref("weight", Number(event.target.value))}
            />
            <p className="range-hint">How much a piece's other colours count next to its main one.</p>
          </div>
          <div className="range">
            <div className="range-head">
              <label htmlFor="toleranceRange">Match range</label>
              <output>{room.prefs.tolerance}</output>
            </div>
            <input
              type="range"
              id="toleranceRange"
              min={4}
              max={30}
              step={1}
              value={room.prefs.tolerance}
              onChange={(event) => room.setPref("tolerance", Number(event.target.value))}
            />
            <p className="range-hint">Higher shows more, looser matches.</p>
          </div>
          <button className="btn btn--text" type="button" onClick={room.resetPrefs}>
            Reset
          </button>
        </details>
      </div>
    </details>
  );
}

/* ---------------- Type chips ---------------- */

function Chips({ ref }: { ref: React.RefObject<HTMLDivElement | null> }) {
  const room = useRoom();
  const { view, catalog, game } = room;
  const owned = useStore(room.owned);
  const presets = useStore(room.presets);
  const counts = useMemo(() => {
    const result = new Map<ItemType, number>();
    for (const item of catalog.items) result.set(item.type, (result.get(item.type) ?? 0) + 1);
    return result;
  }, [catalog]);
  const setCount = armourSets(catalog.items).length;

  // Fade the edges of the scrolling row on phones, and keep the open tab in view.
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const sync = () => {
      const max = row.scrollWidth - row.clientWidth;
      row.classList.toggle("has-more-start", max > 1 && row.scrollLeft > 1);
      row.classList.toggle("has-more-end", max > 1 && row.scrollLeft < max - 1);
    };
    row.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(row);
    return () => {
      row.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, [ref]);
  useEffect(() => {
    const row = ref.current;
    const active = row?.querySelector(".chip.is-active");
    if (row && active && row.scrollWidth > row.clientWidth) active.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [ref, view.type, view.shelf]);

  const chip = (active: boolean) => ({ className: `chip${active ? " is-active" : ""}`, "aria-pressed": active, type: "button" as const });

  return (
    <div className="chip-row" ref={ref} role="group" aria-label="Filter by slot">
      <button {...chip(!view.shelf && !view.type)} onClick={() => room.setTab(null)}>
        All
      </button>
      <button
        {...chip(view.shelf === "saved")}
        className={`chip chip--saved${view.shelf === "saved" ? " is-active" : ""}`}
        title="Looks you've saved"
        onClick={() => room.toggleShelf("saved")}
      >
        <Icon name="bookmark" size={14} />
        Saved<span className="chip-count">{presets.length}</span>
      </button>
      {setCount > 0 && (
        <button {...chip(view.shelf === "sets")} title="Whole armour sets" onClick={() => room.toggleShelf("sets")}>
          Sets<span className="chip-count">{setCount}</span>
        </button>
      )}
      {TYPES.filter((type) => counts.get(type)).map((type) => (
        <button key={type} {...chip(!view.shelf && view.type === type)} onClick={() => room.setTab(type)}>
          {typeLabel(type, game)}
          <span className="chip-count">{counts.get(type)}</span>
        </button>
      ))}
      <span className="chip-sep" aria-hidden="true" />
      <button
        {...chip(view.ownedOnly)}
        className={`chip chip--owned${view.ownedOnly ? " is-active" : ""}`}
        title="Only pieces you've marked as owned"
        onClick={room.toggleOwnedFilter}
      >
        Owned<span className="chip-count">{owned.size}</span>
      </button>
    </div>
  );
}

/* ---------------- Grid ---------------- */

function Grid({ shown }: { shown: Exclude<Shown, { kind: "saved" }> }) {
  const room = useRoom();
  const { catalog, gameKey, prefs } = room;
  const owned = useStore(room.owned);
  const { outfit } = useStore(room.outfit);
  const [limit, setLimit] = useState(FIRST_CHUNK);
  const previewTimer = useRef(0);

  const worn = useMemo(() => new Set(Object.values(outfit).map((entry) => itemKey(entry!))), [outfit]);

  // New results: first chunk now, the rest a chunk per frame.
  useEffect(() => {
    setLimit(FIRST_CHUNK);
    let frame = 0;
    let timer = 0;
    const grow = () => {
      setLimit((current) => {
        if (current >= shown.list.length) return current;
        frame = requestAnimationFrame(() => (timer = window.setTimeout(grow, 0)));
        return current + CHUNK;
      });
    };
    frame = requestAnimationFrame(() => (timer = window.setTimeout(grow, 0)));
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [shown]);

  const itemOf = (event: { target: EventTarget }) => {
    const card = (event.target as Element).closest<HTMLElement>(".card:not(.set-card)");
    return card ? (catalog.items[Number(card.dataset.id)] ?? null) : null;
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element;
    const setNode = target.closest<HTMLElement>(".set-card");
    if (setNode) {
      const set = armourSets(catalog.items).find((entry) => entry.key === setNode.dataset.set);
      if (!set) return;
      if (target.closest(".card-own")) room.toggleSetOwned(set);
      else if (target.closest(".card-media")) room.wearSet(set);
      return;
    }
    const item = itemOf(event);
    if (!item) return;
    if (target.closest(".card-own")) room.owned.toggle(item);
    else if (target.closest(".card-info, .card-name")) room.openDetails(item);
    else if (target.closest(".card-media")) room.toggleEquip(item);
  };

  // Desktop: resting the pointer on a card tries it on the figure.
  const onPointerOver = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const item = itemOf(event);
    if (item === room.view.preview?.item) return;
    clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => room.setPreview(item), item ? 90 : 160);
  };
  const onPointerLeave = () => {
    clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => room.setPreview(null), 120);
  };
  useEffect(() => () => clearTimeout(previewTimer.current), []);

  const style = { "--card-min": `${prefs.size}px` } as React.CSSProperties;
  const visible = shown.list.slice(0, limit);

  return (
    <div
      className={`item-grid${shown.kind === "sets" ? " is-sets" : ""}`}
      id="grid"
      style={style}
      onClick={onClick}
      onPointerOver={onPointerOver}
      onPointerLeave={onPointerLeave}
    >
      {shown.list.length === 0 ? (
        <Empty />
      ) : shown.kind === "sets" ? (
        (visible as (ArmourSet & { match?: number })[]).map((set) => (
          <SetCard
            key={set.key}
            set={set}
            gameKey={gameKey}
            worn={set.list.every((item) => worn.has(itemKey(item)))}
            owned={set.list.every((item) => owned.has(itemKey(item)))}
            match={set.match}
          />
        ))
      ) : (
        (visible as Item[]).map((item) => (
          <Card
            key={item.id}
            item={item}
            gameKey={gameKey}
            worn={worn.has(itemKey(item))}
            owned={owned.has(itemKey(item))}
            match={shown.match.get(item.id)}
          />
        ))
      )}
    </div>
  );
}

const Card = memo(function Card({ item, gameKey, worn, owned, match }: { item: Item; gameKey: GameKey; worn: boolean; owned: boolean; match?: number }) {
  return (
    <article className={`card${worn ? " is-equipped" : ""}${owned ? " is-owned" : ""}`} data-id={item.id} data-match={match ? `${match}%` : undefined}>
      <button className="card-media" type="button" aria-label={`Wear ${item.name}`} title="Wear">
        <img src={iconUrl(gameKey, item)} alt="" loading="lazy" decoding="async" width={200} height={200} draggable={false} />
      </button>
      <div className="card-body">
        <p className="card-name" title={`${item.name}: details`}>
          {item.name}
        </p>
      </div>
      <button className="card-add card-info" type="button" aria-label={`${item.name}: details`} title="Details">
        <Ico name="more" size={16} />
      </button>
      <OwnButton label={item.name} owned={owned} />
    </article>
  );
});

const SetCard = memo(function SetCard({ set, gameKey, worn, owned, match }: { set: ArmourSet; gameKey: GameKey; worn: boolean; owned: boolean; match?: number }) {
  return (
    <article className={`card set-card${worn ? " is-equipped" : ""}`} data-set={set.key} data-match={match ? `${match}%` : undefined}>
      <button className="card-media set-media" type="button" aria-label={`Wear the ${set.name} set`}>
        <span className="set-grid">
          {(["head", "chest", "hands", "legs"] as const).map((type) => {
            const piece = set.pieces[type];
            return piece ? <img key={type} src={iconUrl(gameKey, piece)} alt="" loading="lazy" decoding="async" /> : <span key={type} className="set-gap" />;
          })}
        </span>
      </button>
      <OwnButton label={`the whole ${set.name} set`} owned={owned} />
      <div className="card-body">
        <p className="card-name">
          {set.name}
          <span className="set-count"> · {set.list.length} pieces</span>
        </p>
      </div>
    </article>
  );
});

/** Lozenge toggle in the corner of a card: owned (lit) or not (unlit). */
function OwnButton({ label, owned }: { label: string; owned: boolean }) {
  return (
    <button
      className="card-own"
      type="button"
      aria-pressed={owned}
      aria-label={`I have ${label}`}
      title={owned ? "Owned (click to unmark)" : "Mark as owned"}
    />
  );
}

function Empty() {
  const room = useRoom();
  const { colour } = room.view;
  return (
    <div className="empty">
      <p className="empty-title">Only ash here.</p>
      <p className="muted">{colour ? "Nothing burns close to this colour." : "Try another name or slot."}</p>
      <div className="empty-actions">
        {colour && room.prefs.tolerance < 30 && (
          <button className="btn" type="button" onClick={() => room.setPref("tolerance", Math.min(30, room.prefs.tolerance + 6))}>
            Widen the search
          </button>
        )}
        <button className="btn btn--text" type="button" onClick={room.resetFilters}>
          Clear filters
        </button>
      </div>
    </div>
  );
}

/* ---------------- Keys ---------------- */

export function isTyping(): boolean {
  const tag = document.activeElement?.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(document.querySelector("dialog[open]"));
}

/** ← and →: wear the previous or next piece for the body part being dressed. */
function useArrowKeys(list: Item[] | null) {
  const room = useRoom();
  const latest = useRef({ room, list });
  latest.current = { room, list };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const { room, list } = latest.current;
      if (!list || !room.view.target || room.view.presenting || event.metaKey || event.ctrlKey || event.altKey || isTyping()) return;
      const slot = getSlot(room.view.target);
      const options = list.filter((item) => slot.accepts.includes(item.type));
      if (!options.length) return;
      event.preventDefault();
      const worn = room.outfit.getSnapshot().outfit[slot.id];
      const at = worn ? options.findIndex((item) => itemKey(item) === itemKey(worn)) : -1;
      const step = event.key === "ArrowRight" ? 1 : -1;
      const next = options[at < 0 ? (step > 0 ? 0 : options.length - 1) : (at + step + options.length) % options.length]!;
      room.setPreview(null);
      room.outfit.equip(next, slot.id);
      document.querySelector(`#grid [data-id="${next.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

