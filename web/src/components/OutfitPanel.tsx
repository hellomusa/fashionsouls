import { SLOTS, Stylist, iconUrl, suggestName, type Catalog, type GameKey, type SlotId } from "../core";
import { FigureStage } from "./FigureStage";
import { outfitStore, useStore } from "../app/hooks";

interface Props {
  gameKey: GameKey;
  catalog: Catalog;
  target: SlotId | null;
  onTarget: (slot: SlotId) => void;
}

export function OutfitPanel({ gameKey, catalog, target, onTarget }: Props) {
  const store = outfitStore(gameKey);
  const { outfit, locks, canUndo } = useStore(store);
  const { items, byKey } = catalog;
  const name = suggestName(outfit, byKey, gameKey);
  const empty = Object.keys(outfit).length === 0;

  return (
    <aside className="outfit" aria-label="Outfit">
      <h2>{name || "Your outfit"}</h2>
      <FigureStage gameKey={gameKey} outfit={outfit} onSelect={onTarget} />
      <ul className="slots">
        {SLOTS.map((slot) => {
          const entry = outfit[slot.id];
          return (
            <li key={slot.id} className="slot" data-target={target === slot.id || undefined}>
              <button
                type="button"
                className="slot-label"
                aria-pressed={target === slot.id}
                onClick={() => onTarget(slot.id)}
                title={`Choose ${slot.label.toLowerCase()}`}
              >
                {slot.label}
              </button>
              {entry ? (
                <>
                  <img src={iconUrl(gameKey, entry)} alt="" width={48} height={48} />
                  <span className="name">{entry.name}</span>
                  <button
                    type="button"
                    aria-pressed={locks.has(slot.id)}
                    onClick={() => store.toggleLock(slot.id)}
                    title="Keep this piece when shuffling"
                  >
                    {locks.has(slot.id) ? "Locked" : "Lock"}
                  </button>
                  <button type="button" onClick={() => store.remove(slot.id)} aria-label={`Remove ${entry.name}`}>
                    ×
                  </button>
                </>
              ) : (
                <span className="empty">Empty</span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button type="button" disabled={empty} onClick={() => store.replace(Stylist.complete(items, outfit, byKey))}>
          Complete the look
        </button>
        <button type="button" onClick={() => store.replace(Stylist.shuffle(items, outfit, byKey, (id) => locks.has(id)))}>
          Shuffle
        </button>
        <button type="button" disabled={!canUndo} onClick={() => store.undo()}>
          Undo
        </button>
        <button type="button" disabled={empty} onClick={() => store.clear()}>
          Clear
        </button>
      </div>
    </aside>
  );
}
