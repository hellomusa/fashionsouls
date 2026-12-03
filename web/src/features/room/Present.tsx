import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { suggestName } from "../../core";
import { useStore } from "../../app/hooks";
import { compose, contentFrame, paint } from "../../figure";
import { Ico } from "../../ui/Icon";
import { useRoom } from "./state";

type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };

/**
 * Full screen, nothing but the figure and its name: for screen recording.
 * Tap (or Space) shuffles; Esc, swiping down or leaving full screen exits.
 * Layout keeps to phone safe zones (top ~12% and bottom ~22% clear).
 */
export function Present() {
  const room = useRoom();
  const { outfit } = useStore(room.outfit);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [awake, setAwake] = useState(true);
  const [hintGone, setHintGone] = useState(false);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [touch] = useState(() => window.matchMedia("(hover: none)").matches);
  const [hint] = useState(() => `${Object.keys(outfit).length ? "Tap to shuffle" : "Tap to begin"} · ${touch ? "swipe down to leave" : "Esc to leave"}`);
  const title = room.name.trim() || suggestName(outfit, room.catalog.byKey, room.gameKey);
  const leave = () => room.setPresenting(false);

  const latest = useRef({ room, leave });
  useLayoutEffect(() => {
    latest.current = { room, leave };
  });
  const step = () => {
    latest.current.room.shuffle({ quiet: true });
    setHintGone(true);
  };

  // Draw whenever the outfit or the window changes.
  useEffect(() => {
    let live = true;
    compose(room.gameKey, outfit).then((scene) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!live || !canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size.w * dpr);
      canvas.height = Math.round(size.h * dpr);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const frame = contentFrame(scene, 0.06);
      frame.bottom -= 0.18;
      const top = size.h * 0.22;
      const bottom = size.h * 0.8;
      paint(ctx, scene, { x: 0, y: top * dpr, width: canvas.width, height: (bottom - top) * dpr }, { frame, glow: false });
    });
    return () => {
      live = false;
    };
  }, [room.gameKey, outfit, size]);

  useEffect(() => {
    const root = rootRef.current as FullscreenElement | null;
    const doc = document as FullscreenDocument;
    document.body.classList.add("is-presenting");
    root?.querySelector<HTMLButtonElement>(".present-close")?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current.leave();
      else if (event.key === " " || event.key === "Enter" || event.key.toLowerCase() === "s") {
        event.preventDefault();
        step();
      }
    };
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    // Safari swallows Esc to leave full screen, so leaving full screen leaves present mode too.
    let wasFull = false;
    const onFull = () => {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) wasFull = true;
      else if (wasFull) latest.current.leave();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onFull);
    document.addEventListener("webkitfullscreenchange", onFull);
    if (root && !window.matchMedia("(hover: none)").matches) {
      if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
      else root.webkitRequestFullscreen?.();
    }
    const hintTimer = setTimeout(() => setHintGone(true), 2400);
    return () => {
      clearTimeout(hintTimer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("fullscreenchange", onFull);
      document.removeEventListener("webkitfullscreenchange", onFull);
      if (doc.fullscreenElement) doc.exitFullscreen().catch(() => {});
      else if (doc.webkitFullscreenElement) doc.webkitExitFullscreen?.();
      document.body.classList.remove("is-presenting");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The close button and hint fade after a moment without the mouse moving.
  const idle = useRef(0);
  const wake = () => {
    setAwake(true);
    clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setAwake(false), 2200);
  };
  useEffect(() => {
    wake();
    return () => clearTimeout(idle.current);
  }, []);

  const startY = useRef<number | null>(null);

  return createPortal(
    <div
      ref={rootRef}
      className={`present${awake ? " is-awake" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Present mode"
      onMouseMove={wake}
      onPointerDown={(event) => (startY.current = event.clientY)}
      onPointerUp={(event) => {
        // Swipe down leaves (touch screens have no Esc, and the close button hides).
        if (startY.current !== null && event.clientY - startY.current > 90) {
          event.preventDefault();
          startY.current = null;
          leave();
          return;
        }
        startY.current = null;
      }}
      onClick={(event) => {
        if ((event.target as Element).closest(".present-close")) leave();
        else step();
      }}
    >
      <canvas ref={canvasRef} className="present-canvas" />
      <div className="present-head">
        <p className="present-game">{room.game.title}</p>
        <p className="present-title">{title}</p>
      </div>
      <p className={`present-hint${hintGone ? " is-gone" : ""}`}>{hint}</p>
      <button className="present-close" type="button" aria-label="Leave present mode">
        <Ico name="close" size={20} />
      </button>
    </div>,
    document.body,
  );
}
