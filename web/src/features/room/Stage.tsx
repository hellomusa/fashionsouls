import { useMemo, useState } from "react";
import { SLOTS, iconUrl, toRef, type Outfit, type SlotId } from "../../core";
import { useStore } from "../../app/hooks";
import { FigureStage } from "../../components/FigureStage";
import { Ico, Icon } from "../../ui/Icon";
import { useRoom } from "./state";

/** The figure, its styling tools and the body-part rail. */
export function Stage() {
  const room = useRoom();
  const { outfit: worn, locks, canUndo } = useStore(room.outfit);
  const [railHover, setRailHover] = useState<SlotId | null>(null);
  const count = Object.keys(worn).length;
  const preview = room.view.preview;

  // The figure shows the outfit, with a hovered piece tried on.
  const shown = useMemo<Outfit>(
    () => (preview ? { ...worn, [preview.slot]: toRef(preview.item) } : worn),
    [worn, preview],
  );

  return (
    <div className="stage-card">
      <div className="stage-toolbar" role="toolbar" aria-label="Styling tools">
        <button className="tool" type="button" id="toolShuffle" title="Swap every unlocked piece for another that fits (S)" onClick={() => room.shuffle()}>
          <Icon name="dice" size={17} />
          <span>{count ? "Shuffle" : "Surprise me"}</span>
        </button>
        <button
          className="tool"
          type="button"
          id="toolComplete"
          title="Fill the empty slots with pieces that go with what you have"
          disabled={count === 0 || count === SLOTS.length}
          onClick={room.complete}
        >
          <Icon name="sparkle" size={17} />
          <span>Complete</span>
        </button>
        <span className="tool-spacer" />
        <button
          className="tool tool--icon hide-sm"
          type="button"
          aria-label="Present"
          title="Full screen, nothing else on it. Tap to shuffle; good for screen recording (P)"
          onClick={() => room.setPresenting(true)}
        >
          <Icon name="present" size={17} />
        </button>
        <button className="tool tool--icon" type="button" id="toolUndo" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={() => room.outfit.undo()}>
          <Icon name="undo" size={17} />
        </button>
        <button
          className="tool show-sm"
          type="button"
          id="toolMore"
          aria-controls="roomDetails"
          aria-expanded={room.view.sheet}
          onClick={() => room.setSheet(!room.view.sheet)}
        >
          <Icon name="more" size={17} />
          <span>Outfit</span>
        </button>
      </div>
      <div className="stage-body">
        <FigureStage gameKey={room.gameKey} outfit={shown} onSelect={room.pickSlot} highlight={railHover}>
          <p className="stage-empty" hidden={count > 0}>
            Tap a piece to put it on.
          </p>
        </FigureStage>
        <ul className="slot-rail" aria-label="Body parts" onPointerLeave={() => setRailHover(null)}>
          {SLOTS.map((slot) => {
            const entry = worn[slot.id];
            const target = room.view.target === slot.id;
            return (
              <li
                key={slot.id}
                className={`rail-slot${entry ? " is-filled" : ""}${target ? " is-target" : ""}`}
                data-slot={slot.id}
                onPointerEnter={() => setRailHover(entry ? slot.id : null)}
              >
                <button
                  className="rail-button"
                  type="button"
                  aria-pressed={target}
                  aria-label={entry ? `${slot.label}: ${entry.name}, details` : `${slot.label}: choose a piece`}
                  title={entry ? `${slot.label}: ${entry.name}` : slot.label}
                  onClick={() => room.pickSlot(slot.id)}
                >
                  {entry ? (
                    <img src={iconUrl(room.gameKey, entry)} alt="" draggable={false} />
                  ) : (
                    <span className="rail-empty">{slot.id === "main" ? "Main" : slot.id === "off" ? "Off" : slot.label}</span>
                  )}
                  {entry && locks.has(slot.id) && (
                    <span className="rail-lock" aria-hidden="true">
                      <Ico name="lock" size={11} />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
