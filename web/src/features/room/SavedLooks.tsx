import { memo, useEffect, useRef, useState, type MouseEvent } from "react";
import { suggestName, type GameKey, type Outfit, type Preset } from "../../core";
import { compose, contentFrame, paint, type Scene } from "../../figure";
import { useStore } from "../../app/hooks";
import { Icon } from "../../ui/Icon";
import { useTheme, type Theme } from "../../ui/theme";
import { toastUndo } from "../../ui/toast";
import { pieceKeys, relativeTime, saveLook } from "./looks";
import { useRoom } from "./state";

/** The Saved tab: every kept look as a small figure. A tap puts it on. */
export function SavedLooks({ list }: { list: readonly Preset[] }) {
  const room = useRoom();
  const { outfit } = useStore(room.outfit);
  const presets = useStore(room.presets);
  const theme = useTheme();
  const current = pieceKeys(outfit);
  const count = Object.keys(outfit).length;
  const savedNow = count > 0 && presets.some((preset) => pieceKeys(preset.outfit) === current);

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element;
    const card = target.closest<HTMLElement>(".look-card");
    const preset = card && presets.find((entry) => entry.id === card.dataset.look);
    if (!preset) return;
    if (target.closest(".look-delete")) {
      room.presets.remove(preset.id);
      toastUndo(`Deleted ${preset.name}`, () => room.presets.add(preset.name, preset.outfit));
    } else if (target.closest(".card-media") && pieceKeys(preset.outfit) !== current) {
      const before = { outfit, name: room.name };
      room.outfit.replace(preset.outfit);
      room.setName(preset.name);
      toastUndo(`Wearing ${preset.name}`, () => {
        room.outfit.replace(before.outfit);
        room.setName(before.name);
      });
    }
  };

  const save = () => saveLook(room, outfit, room.name.trim() || suggestName(outfit, room.catalog.byKey, room.gameKey) || "Untitled outfit");

  if (presets.length === 0) {
    return (
      <div className="item-grid look-grid" id="grid">
        <div className="empty">
          <p className="empty-title">No saved looks yet.</p>
          <p className="muted">
            Press the bookmark <Icon name="bookmark" size={15} /> by the outfit's name to keep one here.
          </p>
          {count > 0 && (
            <div className="empty-actions">
              <button className="btn" type="button" onClick={save}>
                <Icon name="bookmark" size={17} />
                Save this outfit
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="item-grid look-grid" id="grid" onClick={onClick}>
      {count > 0 && !savedNow && !room.view.query && (
        <article className="card look-card look-card--new">
          <button className="card-media" type="button" onClick={save}>
            <Icon name="bookmark" size={26} />
            <span>Save this outfit</span>
          </button>
        </article>
      )}
      {list.map((preset) => (
        <LookCard key={preset.id} preset={preset} gameKey={room.gameKey} worn={pieceKeys(preset.outfit) === current} theme={theme} />
      ))}
      {list.length === 0 && (
        <div className="empty">
          <p className="empty-title">No saved look by that name.</p>
          <div className="empty-actions">
            <button className="btn btn--text" type="button" onClick={() => room.setQuery("")}>
              Clear search
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const LookCard = memo(function LookCard({ preset, gameKey, worn, theme }: { preset: Preset; gameKey: GameKey; worn: boolean; theme: Theme }) {
  const pieces = Object.keys(preset.outfit).length;
  return (
    <article className={`card look-card${worn ? " is-equipped" : ""}`} data-look={preset.id}>
      <button className="card-media" type="button" aria-label={worn ? `${preset.name}, wearing` : `Wear ${preset.name}`} title={worn ? "Wearing" : "Wear"}>
        <LookFigure gameKey={gameKey} outfit={preset.outfit} theme={theme} />
      </button>
      <div className="card-body">
        <p className="card-name">{preset.name}</p>
        <p className="look-meta">
          {worn ? "Wearing" : relativeTime(preset.updated)} · {pieces} {pieces === 1 ? "piece" : "pieces"}
        </p>
      </div>
      <button className="card-add look-delete" type="button" aria-label={`Delete ${preset.name}`} title="Delete">
        <Icon name="trash" size={16} />
      </button>
    </article>
  );
});

/** The look on a small figure, drawn once it scrolls near the screen. */
function LookFigure({ gameKey, outfit, theme }: { gameKey: GameKey; outfit: Outfit; theme: Theme }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), { rootMargin: "300px" });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    compose(gameKey, outfit)
      .then((next) => !cancelled && setScene(next))
      .catch((error) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [near, gameKey, outfit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      paint(ctx, scene, { x: 0, y: 0, width: canvas.width, height: canvas.height }, { frame: contentFrame(scene, 0.06), glow: false });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [scene, theme]);

  return <canvas ref={canvasRef} className={`look-figure${scene ? " is-ready" : ""}`} aria-hidden="true" />;
}
