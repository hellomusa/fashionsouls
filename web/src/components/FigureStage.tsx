import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { getSlot, type GameKey, type Outfit, type SlotId } from "../core";
import { EMPTY_SCENE, FRAME, compose, contentFrame, hitTest, paint, type Hit, type Layer, type Scene, type Transform } from "../figure";

const FADE_MS = 260;

interface Props {
  gameKey: GameKey;
  outfit: Outfit;
  onSelect?: (slot: SlotId) => void;
  /** "fixed" keeps the whole figure frame; "content" crops tight to what's worn. */
  fit?: "fixed" | "content";
  /** Class of the box the canvas fills (it sizes the figure). */
  className?: string;
  /** A slot to light up from outside, such as the body-part rail. */
  highlight?: SlotId | null;
  /** Shown over the figure, such as an empty-state hint. */
  children?: ReactNode;
}

/**
 * The dressed figure on a canvas. Re-composes when the outfit changes, fades
 * new pieces in, highlights the piece under the pointer and reports taps by slot.
 */
export function FigureStage({ gameKey, outfit, onSelect, fit = "fixed", className = "stage", highlight = null, children }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Scene>(EMPTY_SCENE);
  const transformRef = useRef<Transform | null>(null);
  const highlightRef = useRef<SlotId | null>(null);
  const hoverRef = useRef<SlotId | null>(null);
  const bornRef = useRef(new WeakMap<Layer, number>());
  const frameRequest = useRef(0);
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  // Drawing reads refs only, so observers and animation frames can call the latest version.
  const drawRef = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    drawRef.current = draw;
  });
  const draw = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scene = sceneRef.current;
    const now = performance.now();
    const fade = (layer: Layer) => {
      const born = bornRef.current.get(layer);
      return born === undefined ? 1 : Math.min(1, (now - born) / FADE_MS);
    };
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    transformRef.current = paint(
      ctx,
      scene,
      { x: 0, y: 0, width: canvas.width, height: canvas.height },
      {
        highlight: hoverRef.current ?? highlightRef.current,
        fade,
        frame: fit === "content" ? contentFrame(scene, 0.06) : FRAME,
        background: fit !== "content",
      },
    );
    if (scene.layers.some((layer) => fade(layer) < 1) && !frameRequest.current) {
      frameRequest.current = requestAnimationFrame(() => {
        frameRequest.current = 0;
        drawRef.current();
      });
    }
  };

  // Size the canvas to its box (capped at 2× for memory), and redraw on theme changes.
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      // A canvas sizes itself by its pixel count unless told otherwise.
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      drawRef.current();
    };
    const resizer = new ResizeObserver(resize);
    resizer.observe(container);
    const theme = new MutationObserver(() => drawRef.current());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      resizer.disconnect();
      theme.disconnect();
      cancelAnimationFrame(frameRequest.current);
      frameRequest.current = 0;
    };
  }, []);

  // Re-compose when the outfit changes. Pieces that weren't there before fade in.
  useEffect(() => {
    let cancelled = false;
    compose(gameKey, outfit).then((next) => {
      if (cancelled) return;
      const before = new Set(sceneRef.current.layers.map((layer) => `${layer.slot}|${layer.name}`));
      const now = performance.now();
      for (const layer of next.layers) {
        if (!before.has(`${layer.slot}|${layer.name}`)) bornRef.current.set(layer, now);
      }
      sceneRef.current = next;
      setEmpty(next.layers.length === 0);
      drawRef.current();
    });
    return () => {
      cancelled = true;
    };
  }, [gameKey, outfit]);

  const hitAt = (event: ReactMouseEvent<HTMLCanvasElement>): Hit | null => {
    const canvas = canvasRef.current;
    const transform = transformRef.current;
    if (!canvas || !transform) return null;
    const rect = canvas.getBoundingClientRect();
    const ratio = canvas.width / rect.width;
    return hitTest(sceneRef.current, transform, (event.clientX - rect.left) * ratio, (event.clientY - rect.top) * ratio);
  };

  const setHighlight = (slot: SlotId | null) => {
    if (slot === hoverRef.current) return;
    hoverRef.current = slot;
    drawRef.current();
  };

  useEffect(() => {
    highlightRef.current = highlight;
    drawRef.current();
  }, [highlight]);

  return (
    <div ref={containerRef} className={className} data-empty={empty || undefined}>
      {children}
      <canvas
        ref={canvasRef}
        className="figure-canvas"
        role="img"
        aria-label={empty ? "Empty mannequin" : "Your outfit on a figure"}
        onPointerMove={(event) => {
          const hit = hitAt(event);
          event.currentTarget.style.cursor = hit ? "pointer" : "";
          setHighlight(hit && !hit.empty ? hit.slot : null);
          if (!hit) return setTip(null);
          const rect = event.currentTarget.getBoundingClientRect();
          setTip({
            text: hit.empty ? getSlot(hit.slot).label : hit.name,
            x: event.clientX - rect.left + 14,
            y: event.clientY - rect.top + 16,
          });
        }}
        onPointerLeave={() => {
          setHighlight(null);
          setTip(null);
        }}
        onClick={(event) => {
          const hit = hitAt(event);
          if (hit) onSelect?.(hit.slot);
        }}
      />
      {tip && (
        <div className="stage-tip" style={{ transform: `translate(${tip.x}px, ${tip.y}px)` }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
