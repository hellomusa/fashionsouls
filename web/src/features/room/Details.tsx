import { useMemo, useRef, useState } from "react";
import {
  equipRoll,
  formatWeight,
  shareLink,
  shareQuery,
  store,
  suggestName,
  type Outfit,
} from "../../core";
import { useStore } from "../../app/hooks";
import { hrefFor } from "../../app/router";
import { closeMenu } from "../../ui/menus";
import { Icon } from "../../ui/Icon";
import { toast, toastUndo } from "../../ui/toast";
import { deliver, renderCard, slugify, type ExportFormat } from "./exportCard";
import { pieceKeys, saveLook } from "./looks";
import { useRoom } from "./state";

/** The outfit's name, keep and share, and equip load. A bottom sheet on phones. */
export function Details() {
  const room = useRoom();
  const { outfit } = useStore(room.outfit);
  const count = Object.keys(outfit).length;
  const suggested = useMemo(() => suggestName(outfit, room.catalog.byKey, room.gameKey), [outfit, room.catalog, room.gameKey]);
  const title = () => room.name.trim() || suggested;
  const presets = useStore(room.presets);
  // The saved look this outfit is, if any: same pieces in the same slots.
  const saved = count ? presets.find((preset) => pieceKeys(preset.outfit) === pieceKeys(outfit)) : undefined;

  return (
    <div className="room-details" id="roomDetails">
      <div className="sheet-head show-sm">
        <h2 className="panel-title">Outfit</h2>
        <button className="icon-btn" type="button" aria-label="Close" onClick={() => room.setSheet(false)}>
          <Icon name="close" size={17} />
        </button>
      </div>
      <div className="outfit-head">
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
        <button
          className="btn save-toggle"
          type="button"
          aria-pressed={Boolean(saved)}
          aria-label={saved ? `Saved as ${saved.name}. Remove from saved looks` : "Save to your looks"}
          title={saved ? "In your saved looks (click to remove)" : "Save to your looks"}
          disabled={count === 0}
          onClick={toggleSaved}
        >
          <Icon name="bookmark" size={20} />
        </button>
        <ShareMenu disabled={count === 0} title={title} outfit={outfit} />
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
    </div>
  );

  /** The bookmark: save this look, or forget it if it's already saved (with Undo). */
  function toggleSaved() {
    if (!count) return;
    if (saved) {
      room.presets.remove(saved.id);
      toastUndo(`Removed from saved looks`, () => room.presets.add(saved.name, saved.outfit));
      return;
    }
    saveLook(room, outfit, title() || "Untitled outfit");
  }
}

/** Everything that sends the look somewhere else: a link, or a picture of it. */
function ShareMenu({ disabled, title, outfit }: { disabled: boolean; title: () => string; outfit: Outfit }) {
  const { gameKey } = useRoom();
  const menu = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [touch] = useState(() => window.matchMedia("(hover: none)").matches);
  const close = () => menu.current && closeMenu(menu.current);

  const sendLink = async () => {
    close();
    const name = title();
    const url = new URL(hrefFor({ page: "room", game: gameKey }, shareQuery(outfit, name)), location.href).href;
    if ((await shareLink(url, name)) === "copied") toast("Link copied");
  };

  const sendImage = async (format: ExportFormat) => {
    close();
    setBusy(true);
    try {
      const name = title() || "Untitled outfit";
      const canvas = await renderCard(gameKey, outfit, name, format);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Canvas produced no image");
      if ((await deliver(blob, `${slugify(name)}-${gameKey}-${format}.png`, name)) === "saved") toast("Image downloaded");
    } catch (error) {
      console.error(error);
      toast("Couldn't make the image. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className={`share-menu${disabled ? " is-disabled" : ""}`} data-menu ref={menu}>
      <summary className={`btn btn--primary${busy ? " is-busy" : ""}`} aria-label="Share this look">
        <Icon name="share" size={17} />
        <span>Share</span>
      </summary>
      <div className="popover share-popover" role="menu">
        <button className="share-option" type="button" role="menuitem" onClick={sendLink}>
          <span className="share-glyph" aria-hidden="true">
            <Icon name="link" size={20} />
          </span>
          <span>
            <strong>{touch ? "Send link" : "Copy link"}</strong>
            <span className="muted">Opens this exact look, ready to change</span>
          </span>
        </button>
        <hr className="share-divider" />
        <button className="share-option" type="button" role="menuitem" onClick={() => sendImage("post")}>
          <span className="share-glyph" aria-hidden="true">
            <span className="share-shape share-shape--post" />
          </span>
          <span>
            <strong>Post image</strong>
            <span className="muted">4:5 picture with every piece listed</span>
          </span>
        </button>
        <button className="share-option" type="button" role="menuitem" onClick={() => sendImage("story")}>
          <span className="share-glyph" aria-hidden="true">
            <span className="share-shape share-shape--story" />
          </span>
          <span>
            <strong>Story image</strong>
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
