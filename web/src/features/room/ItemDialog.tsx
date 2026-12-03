import { useEffect, useMemo, useRef } from "react";
import {
  SLOTS,
  TYPES,
  formatWeight,
  hexToLab,
  iconUrl,
  itemDistance,
  itemKey,
  typeLabel,
  wikiName,
  type Item,
  type ItemType,
  type SlotId,
} from "../../core";
import { useStore } from "../../app/hooks";
import { Ico } from "../../ui/Icon";
import { toast } from "../../ui/toast";
import { scrollToWardrobe, useRoom } from "./state";

/** The closest piece of each other type to an item's main colour. */
function pairings(items: readonly Item[], item: Item): Item[] {
  const lab = hexToLab(item.primaryColor);
  const best = new Map<ItemType, { item: Item; distance: number }>();
  for (const candidate of items) {
    if (candidate.type === item.type || candidate.id === item.id) continue;
    const distance = itemDistance(lab, candidate, 0.35);
    const current = best.get(candidate.type);
    if (!current || distance < current.distance) best.set(candidate.type, { item: candidate, distance });
  }
  return TYPES.flatMap((type) => {
    const entry = best.get(type);
    return entry ? [entry.item] : [];
  });
}

const STAT_ORDER = ["Str", "Dex", "Int", "Fai", "Arc"];

/** Details for one piece: colours to match, try on, where to find it, what goes with it. */
export function ItemDialog() {
  const room = useRoom();
  const ref = useRef<HTMLDialogElement>(null);
  const { outfit, locks } = useStore(room.outfit);
  const owned = useStore(room.owned);
  const details = room.view.details;
  const item = details ? room.catalog.byKey.get(details.key) : undefined;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (item && !dialog.open) dialog.showModal();
    else if (!item && dialog.open) dialog.close();
    if (item) dialog.scrollTop = 0;
  }, [item]);

  // Worn pieces in slot order, for stepping through the outfit.
  const wornSlots = SLOTS.filter((slot) => {
    const entry = outfit[slot.id];
    return entry && room.catalog.byKey.has(itemKey(entry));
  });
  const wornIn: SlotId | null =
    details?.slot && outfit[details.slot] && item && itemKey(outfit[details.slot]!) === itemKey(item)
      ? details.slot
      : ((Object.entries(outfit).find(([, entry]) => item && entry && itemKey(entry) === itemKey(item))?.[0] as SlotId | undefined) ?? null);
  const at = wornSlots.findIndex((slot) => slot.id === wornIn);
  const showSlot = (by: number) => {
    const slot = wornSlots[(at + by + wornSlots.length) % wornSlots.length];
    const entry = slot && outfit[slot.id];
    const next = entry && room.catalog.byKey.get(itemKey(entry));
    if (slot && next) room.openDetails(next, slot.id);
  };

  const pairs = useMemo(() => (item ? pairings(room.catalog.items, item) : []), [item, room.catalog]);
  const label = (slot: (typeof SLOTS)[number]) => (slot.id === "off" && room.game.offhand ? room.game.offhand : slot.label);

  return (
    <dialog
      ref={ref}
      className="dialog item-dialog"
      aria-labelledby="itemDialogTitle"
      onClose={room.closeDetails}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      onKeyDown={(event) => {
        if (at < 0 || wornSlots.length < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        const target = event.target as HTMLInputElement;
        if (target.tagName === "INPUT" && target.type !== "checkbox") return;
        event.preventDefault();
        showSlot(event.key === "ArrowRight" ? 1 : -1);
      }}
    >
      {item && (
        <div className="item-dialog-inner">
          <button className="icon-btn dialog-close" type="button" aria-label="Close" onClick={() => ref.current?.close()}>
            <Ico name="close" />
          </button>
          <div className="item-dialog-media">
            <img
              key={item.id}
              src={iconUrl(room.gameKey, item, { hd: true })}
              alt={item.name}
              onError={(event) => {
                const fallback = iconUrl(room.gameKey, item);
                if (!event.currentTarget.src.endsWith(fallback)) event.currentTarget.src = fallback;
              }}
            />
          </div>
          <div className="item-dialog-body">
            {at >= 0 ? (
              <div className="dialog-nav">
                <p className="eyebrow">
                  {label(wornSlots[at]!)} · {at + 1} of {wornSlots.length}
                </p>
                {wornSlots.length > 1 && (
                  <span className="dialog-steps">
                    {[-1, 1].map((by) => {
                      const slot = wornSlots[(at + by + wornSlots.length) % wornSlots.length]!;
                      return (
                        <button
                          key={by}
                          className="icon-btn icon-btn--sm"
                          type="button"
                          aria-label={`${by < 0 ? "Previous" : "Next"}: ${label(slot)}`}
                          title={`${label(slot)} (${by < 0 ? "←" : "→"})`}
                          onClick={() => showSlot(by)}
                        >
                          <Ico name={by < 0 ? "prev" : "next"} size={16} />
                        </button>
                      );
                    })}
                  </span>
                )}
              </div>
            ) : (
              <p className="eyebrow">{typeLabel(item.type, room.game)}</p>
            )}
            <h2 id="itemDialogTitle" className="item-dialog-title">
              {item.name}
            </h2>
            <ul className="palette-list">
              {[item.primaryColor, ...item.secondaryColors].slice(0, 3).map((hex, index) => (
                <li key={`${hex}-${index}`}>
                  <button
                    className="palette-row"
                    type="button"
                    onClick={() => {
                      ref.current?.close();
                      room.setColour(hex);
                      scrollToWardrobe();
                    }}
                  >
                    <span className="palette-chip" style={{ "--c": hex } as React.CSSProperties} />
                    <span className="palette-role">{index === 0 ? "Main" : "Accent"}</span>
                    <span className="palette-hex">{hex.toUpperCase()}</span>
                    <span className="palette-go">
                      Match
                      <Ico name="drop" size={14} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="dialog-actions">
              <button
                className={`btn${wornIn ? "" : " btn--primary"}`}
                type="button"
                onClick={() => {
                  ref.current?.close();
                  if (wornIn) room.outfit.remove(wornIn);
                  else room.toggleEquip(item);
                }}
              >
                {wornIn ? "Take off" : "Try on"}
              </button>
              {item.link && (
                <a className="btn" href={item.link} target="_blank" rel="noopener noreferrer" title={`Where to find it, on ${wikiName(item.link)}`}>
                  Where to find
                  <Ico name="external" size={15} />
                </a>
              )}
            </div>
            <label className="own-toggle">
              <input
                type="checkbox"
                checked={owned.has(itemKey(item))}
                onChange={() => {
                  const now = room.owned.toggle(item);
                  toast(now ? `Owned: ${item.name}` : `Not owned: ${item.name}`);
                }}
              />
              <span className="own-box" aria-hidden="true" />
              <span>I have this</span>
            </label>
            {wornIn && (
              <label className="own-toggle" title="Shuffle leaves this piece where it is">
                <input type="checkbox" checked={locks.has(wornIn)} onChange={() => room.outfit.toggleLock(wornIn)} />
                <span className="own-box" aria-hidden="true" />
                <span>Keep when shuffling</span>
              </label>
            )}
            <StatLine item={item} />
            {item.link && <p className="where-note">Locations, drops and prices are on {wikiName(item.link)}.</p>}
            {pairs.length > 0 && (
              <div className="pairs">
                <p className="pairs-title">Goes well with</p>
                <div className="pairs-grid">
                  {pairs.map((pair) => (
                    <button key={pair.id} className="pair" type="button" title={pair.name} onClick={() => room.openDetails(pair)}>
                      <img src={iconUrl(room.gameKey, pair)} alt="" loading="lazy" />
                      <span>{pair.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

/** "Weight 6.5 · Str 12 · Dex 18 · Int 23", when the game has stats. */
function StatLine({ item }: { item: Item }) {
  const { stats } = useRoom();
  const stat = stats?.stats[item.name];
  if (!stat) return null;
  const reqs = Object.entries(stat.req ?? {}).sort(([a], [b]) => STAT_ORDER.indexOf(a) - STAT_ORDER.indexOf(b));
  return (
    <p className="stat-line">
      {stat.w !== undefined && (
        <span>
          <span className="stat-key">Weight</span>
          {"\u2002"}
          {formatWeight(stat.w)}
        </span>
      )}
      {reqs.map(([key, value]) => (
        <span key={key}>
          <span className="stat-key">{key}</span>
          {" "}
          {value}
        </span>
      ))}
    </p>
  );
}
