import { useDeferredValue, useMemo, useState } from "react";
import {
  TYPES,
  getGame,
  getSlot,
  iconUrl,
  matchPercent,
  normalizeHex,
  searchItems,
  typeLabel,
  type Catalog,
  type GameKey,
  type ItemType,
  type SlotId,
} from "../core";
import { outfitStore, ownedStore, useStore } from "../app/hooks";

const PAGE = 120;

interface Props {
  gameKey: GameKey;
  catalog: Catalog;
  /** When set, only pieces for this slot show, and tapping one wears it there. */
  target: SlotId | null;
  onClearTarget: () => void;
}

export function Wardrobe({ gameKey, catalog, target, onClearTarget }: Props) {
  const game = getGame(gameKey);
  const outfit = outfitStore(gameKey);
  const owned = ownedStore(gameKey);
  const ownedSet = useStore(owned);
  useStore(outfit); // re-render when worn pieces change

  const [text, setText] = useState("");
  const [types, setTypes] = useState<ReadonlySet<ItemType>>(new Set());
  const [colourInput, setColourInput] = useState("");
  const [tolerance, setTolerance] = useState(12);
  const [secondaryWeight, setSecondaryWeight] = useState(0.5);
  const [limit, setLimit] = useState(PAGE);

  const colour = normalizeHex(colourInput);
  // Typing and dragging sliders stay responsive; the grid catches up.
  const slot = target ? getSlot(target) : null;
  // A target slot narrows the types to what it accepts.
  const activeTypes = useMemo(() => (slot ? new Set<ItemType>(slot.accepts) : types), [slot, types]);
  const query = useDeferredValue({ text, types: activeTypes, colour, tolerance, secondaryWeight });
  const hits = useMemo(() => searchItems(catalog.items, query), [catalog, query]);

  const toggleType = (type: ItemType) =>
    setTypes((current) => {
      const next = new Set(current);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });

  return (
    <section className="wardrobe" aria-label="Wardrobe">
      <div className="controls">
        <input
          type="search"
          placeholder={`Search ${catalog.items.length} pieces`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Search by name"
        />
        {slot ? (
          <div className="chips target">
            <span>
              Choosing: <strong>{slot.label}</strong>
            </span>
            <button type="button" onClick={onClearTarget}>
              Show everything
            </button>
          </div>
        ) : (
          <div className="chips" role="group" aria-label="Filter by type">
            {TYPES.map((type) => (
              <button key={type} type="button" aria-pressed={types.has(type)} onClick={() => toggleType(type)}>
                {typeLabel(type, game)}
              </button>
            ))}
          </div>
        )}
        <div className="colour-row">
          <input
            type="color"
            value={colour ?? "#8b1a1a"}
            onChange={(event) => setColourInput(event.target.value)}
            aria-label="Pick a colour"
          />
          <input
            className="hex"
            placeholder="#hex"
            value={colourInput}
            onChange={(event) => setColourInput(event.target.value)}
            aria-label="Colour hex code"
          />
          {colourInput && (
            <button type="button" onClick={() => setColourInput("")}>
              Clear colour
            </button>
          )}
        </div>
        {colour && (
          <div className="sliders">
            <label>
              Closeness {tolerance}
              <input type="range" min={4} max={30} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} />
            </label>
            <label>
              Accent weight {Math.round(secondaryWeight * 100)}%
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={secondaryWeight}
                onChange={(e) => setSecondaryWeight(Number(e.target.value))}
              />
            </label>
          </div>
        )}
        <p className="count" aria-live="polite">
          {hits.length} {hits.length === 1 ? "piece" : "pieces"}
        </p>
      </div>

      <ul className="grid">
        {hits.slice(0, limit).map(({ item, distance }) => {
          const worn = outfit.has(item);
          const isOwned = ownedSet.has(`${item.name}|${item.image}`);
          return (
            <li key={item.id} className="card" data-worn={worn || undefined}>
              <button type="button" className="wear" onClick={() => outfit.equip(item, target ?? undefined)} title={`Wear ${item.name}`}>
                <img src={iconUrl(gameKey, item)} alt="" loading="lazy" width={160} height={160} />
                <span className="name">{item.name}</span>
              </button>
              <div className="meta">
                <span className="swatches" aria-hidden="true">
                  {[item.primaryColor, ...item.secondaryColors].map((hex, i) => (
                    <span key={i} style={{ background: hex }} />
                  ))}
                </span>
                {distance !== null && <span className="match">{matchPercent(distance)}%</span>}
                <button
                  type="button"
                  className="owned"
                  aria-pressed={isOwned}
                  onClick={() => owned.toggle(item)}
                  title={isOwned ? "Owned" : "Mark as owned"}
                >
                  {isOwned ? "Owned" : "Own?"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {hits.length > limit && (
        <button type="button" className="more" onClick={() => setLimit((n) => n + PAGE)}>
          Show more
        </button>
      )}
    </section>
  );
}
