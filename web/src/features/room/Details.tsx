import { useMemo, useRef, useState } from "react";
import {
  SLOTS,
  equipRoll,
  formatWeight,
  iconUrl,
  itemKey,
  shareLink,
  shareQuery,
  store,
  suggestName,
  type Outfit,
  type Preset,
} from "../../core";
import { useStore } from "../../app/hooks";
import { hrefFor } from "../../app/router";
import { closeMenu } from "../../ui/menus";
import { Icon } from "../../ui/Icon";
import { toast, toastUndo } from "../../ui/toast";
import { deliver, renderCard, slugify, type ExportFormat } from "./exportCard";
import { useRoom } from "./state";

/** The outfit's name, actions, equip load and saved looks. A bottom sheet on phones. */
export function Details() {
  const room = useRoom();
  const { outfit } = useStore(room.outfit);
  const count = Object.keys(outfit).length;
  const suggested = useMemo(() => suggestName(outfit, room.catalog.byKey, room.gameKey), [outfit, room.catalog, room.gameKey]);
  const title = () => room.name.trim() || suggested;

  return (
    <div className="room-details" id="roomDetails">
      <div className="sheet-head show-sm">
        <h2 className="panel-title">Outfit</h2>
        <button className="icon-btn" type="button" aria-label="Close" onClick={() => room.setSheet(false)}>
          <Icon name="close" size={17} />
        </button>
      </div>
      <input
        className="outfit-name"
        type="text"
        maxLength={60}
        placeholder={suggested || "Untitled outfit"}
        aria-label="Outfit name"
        autoComplete="off"
        value={room.name}
        onChange={(event) => room.setName(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
      <div className="room-actions">
        <button className="btn" type="button" onClick={() => save(title())}>
          Save
        </button>
        <button
          className="btn"
          type="button"
          disabled={count === 0}
          onClick={async () => {
            const name = title();
            const url = new URL(hrefFor({ page: "room", game: room.gameKey }, shareQuery(outfit, name)), location.href).href;
            if ((await shareLink(url, name)) === "copied") toast("Link copied");
          }}
        >
          Share
        </button>
        <ExportMenu disabled={count === 0} title={title} outfit={outfit} />
      </div>
      <div className="room-tools">
        <label className="own-toggle tool-switch" title="Shuffle and Complete only use pieces you've marked as owned">
          <input type="checkbox" checked={room.stylistOwned} onChange={(event) => room.setStylistOwned(event.target.checked)} />
          <span className="own-box" aria-hidden="true" />
          <span>Owned only</span>
        </label>
        <button className="tool show-sm" type="button" onClick={() => room.setPresenting(true)}>
          <Icon name="present" size={17} />
          <span>Present</span>
        </button>
        <button
          className="btn btn--text"
          type="button"
          disabled={count === 0}
          onClick={() => {
            room.outfit.clear();
            toastUndo("Unequipped", () => room.outfit.undo());
          }}
        >
          Take all off
        </button>
      </div>
      <LoadPanel outfit={outfit} />
      <Presets outfit={outfit} />
    </div>
  );

  function save(name: string) {
    if (!count) return toast("Equip something first");
    const presets = room.presets.getSnapshot();
    const existing = name && presets.find((preset) => preset.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      room.presets.update(existing.id, { outfit });
      return toast(`Saved: ${existing.name}`);
    }
    const preset = room.presets.add(name, outfit);
    if (!room.name.trim()) room.setName(preset.name);
    toast(`Saved: ${preset.name}`);
  }
}

function ExportMenu({ disabled, title, outfit }: { disabled: boolean; title: () => string; outfit: Outfit }) {
  const { gameKey } = useRoom();
  const menu = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);

  const run = async (format: ExportFormat) => {
    if (menu.current) closeMenu(menu.current);
    setBusy(true);
    try {
      const name = title() || "Untitled outfit";
      const canvas = await renderCard(gameKey, outfit, name, format);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Canvas produced no image");
      if ((await deliver(blob, `${slugify(name)}-${gameKey}-${format}.png`, name)) === "saved") toast("Image saved");
    } catch (error) {
      console.error(error);
      toast("Export failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className={`export-menu${disabled ? " is-disabled" : ""}`} data-menu ref={menu}>
      <summary className={`btn btn--primary${busy ? " is-busy" : ""}`}>Export</summary>
      <div className="popover export-popover" role="menu">
        <button className="export-option" type="button" role="menuitem" onClick={() => run("post")}>
          <span className="export-shape export-shape--post" aria-hidden="true" />
          <span>
            <strong>Post</strong>
            <span className="muted">4:5 card with every piece listed</span>
          </span>
        </button>
        <button className="export-option" type="button" role="menuitem" onClick={() => run("story")}>
          <span className="export-shape export-shape--story" aria-hidden="true" />
          <span>
            <strong>Story</strong>
            <span className="muted">9:16 for TikTok, Reels and Stories</span>
          </span>
        </button>
      </div>
    </details>
  );
}

/** Accepts "72.5", "72,5" and " 72 "; null when it isn't a usable load. */
function parseLoad(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) && value > 0 && value < 1000 ? value : null;
}

function LoadPanel({ outfit }: { outfit: Outfit }) {
  const { stats, gameKey } = useRoom();
  const storeKey = `${gameKey}:max-load`;
  const [raw, setRaw] = useState(() => String(store.get(storeKey, "") ?? ""));
  if (!stats) return null;

  const worn = Object.values(outfit);
  let total = 0;
  let unknown = 0;
  for (const entry of worn) {
    const weight = entry && stats.stats[entry.name]?.w;
    if (weight !== undefined) total += weight;
    else unknown++;
  }
  const max = parseLoad(raw);
  const roll = max ? equipRoll(total, max) : null;

  return (
    <div className="load">
      <div className="load-row">
        <span className="label">Weight</span>
        <span className="load-total">
          {formatWeight(total)}
          {unknown ? ` + ${unknown} unknown` : ""}
        </span>
      </div>
      <div className="load-row">
        <label className="label" htmlFor="maxLoad">
          Max equip load
        </label>
        <input
          className={`field load-input${raw.trim() && !max ? " is-invalid-quiet" : ""}`}
          id="maxLoad"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          placeholder="72.5"
          aria-describedby="loadRoll"
          value={raw}
          onChange={(event) => {
            setRaw(event.target.value);
            store.set(storeKey, event.target.value);
          }}
        />
      </div>
      {roll && max && (
        <div className="load-bar" data-roll={roll.name.toLowerCase()}>
          <span style={{ width: `${Math.min(100, roll.ratio * 100)}%` }} />
        </div>
      )}
      <p className="load-roll" id="loadRoll" aria-live="polite">
        {!roll || !max ? (
          raw.trim() ? "Enter a number, like 72.5." : "Enter your max equip load to see your roll."
        ) : (
          <>
            {/* Unknown pieces can only add weight, so the roll is a lower bound. */}
            <span className="load-roll-name" data-roll={roll.name.toLowerCase()}>
              {unknown && roll.name !== "Overloaded" ? `At least ${roll.name.toLowerCase()} roll` : `${roll.name} roll`}
            </span>
            <span className="load-roll-meta">
              {worn.length
                ? `${Math.round(roll.ratio * 100)}% of ${formatWeight(max)}${unknown ? `, ${unknown} ${unknown === 1 ? "piece" : "pieces"} without data` : ""}`
                : "Nothing equipped yet"}
            </span>
            <span className="load-budget">
              Light under {formatWeight(max * 0.3)} · Medium under {formatWeight(max * 0.7)} · Heavy up to {formatWeight(max)}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

function relativeTime(timestamp: number): string {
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

const pieceKeys = (outfit: Outfit) => SLOTS.map((slot) => (outfit[slot.id] ? itemKey(outfit[slot.id]!) : "")).join("/");

function Presets({ outfit }: { outfit: Outfit }) {
  const room = useRoom();
  const presets = useStore(room.presets);
  const current = pieceKeys(outfit);

  const load = (preset: Preset) => {
    room.outfit.replace(preset.outfit);
    room.setName(preset.name);
    toast(preset.name);
  };
  const remove = (preset: Preset) => {
    room.presets.remove(preset.id);
    toastUndo(`Forgotten: ${preset.name}`, () => room.presets.add(preset.name, preset.outfit));
  };

  return (
    <section className="presets" aria-labelledby="presets-title">
      <div className="presets-head">
        <h2 id="presets-title" className="panel-title">
          Saved looks
        </h2>
        <span className="muted">{presets.length || ""}</span>
      </div>
      <div className="preset-list">
        {presets.length === 0 ? (
          <p className="panel-empty">Nothing saved yet. Save a look to come back to it.</p>
        ) : (
          presets.map((preset) => {
            const active = pieceKeys(preset.outfit) === current;
            return (
              <article key={preset.id} className={`preset${active ? " is-active" : ""}`}>
                <button className="preset-main" type="button" title="Load this look" onClick={() => load(preset)}>
                  <span className="preset-thumbs">
                    {SLOTS.map((slot) => {
                      const entry = preset.outfit[slot.id];
                      return entry ? (
                        <img key={slot.id} src={iconUrl(room.gameKey, entry)} alt="" loading="lazy" />
                      ) : (
                        <span key={slot.id} className="bar-empty" />
                      );
                    })}
                  </span>
                  <span className="preset-text">
                    <span className="preset-name">{preset.name}</span>
                    <span className="preset-meta muted">{active ? "Loaded" : relativeTime(preset.updated)}</span>
                  </span>
                </button>
                <div className="preset-actions">
                  <button
                    className="icon-btn icon-btn--sm"
                    type="button"
                    title="Overwrite with current outfit"
                    aria-label={`Overwrite ${preset.name} with current outfit`}
                    onClick={() => {
                      room.presets.update(preset.id, { outfit, name: room.name.trim() || preset.name });
                      toast(`Saved: ${preset.name}`);
                    }}
                  >
                    <Icon name="save" size={16} />
                  </button>
                  <button
                    className="icon-btn icon-btn--sm"
                    type="button"
                    title="Delete look"
                    aria-label={`Delete ${preset.name}`}
                    onClick={() => remove(preset)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
