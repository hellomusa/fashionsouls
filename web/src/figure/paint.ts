/** Painting a scene onto a 2D canvas, and hit testing it. */
import type { SlotId } from "../core";
import { ARM, FRAME, clamp, type Frame } from "./tuning";
import type { Layer, Scene } from "./types";

type RGBA = [number, number, number, number];

export interface FigureColours {
  light: boolean;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  mannequin: string;
  mannequinSolid: string;
  mannequinEdge: string;
  shadow: string;
  contact: string;
  glow: RGBA;
  /** Firelight pooling on the floor around the feet. */
  floor: RGBA;
}

export function themeColours(root: HTMLElement = document.documentElement): FigureColours {
  const css = getComputedStyle(root);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const light = root.dataset.theme === "light";
  return {
    light,
    bg: v("--bg"),
    surface: v("--surface"),
    text: v("--text"),
    muted: v("--muted"),
    line: v("--line-strong"),
    accent: v("--accent"),
    mannequin: light ? "rgba(60, 48, 36, 0.1)" : "rgba(236, 228, 216, 0.085)",
    mannequinSolid: light ? "rgba(60, 48, 36, 0.2)" : "rgba(236, 228, 216, 0.16)",
    mannequinEdge: light ? "rgba(60, 48, 36, 0.16)" : "rgba(236, 228, 216, 0.12)",
    shadow: light ? "rgba(40, 30, 20, 0.28)" : "rgba(0, 0, 0, 0.6)",
    contact: light ? "rgba(40, 30, 20, 0.22)" : "rgba(0, 0, 0, 0.55)",
    glow: light ? [255, 252, 244, 0.65] : [236, 228, 216, 0.04],
    floor: light ? [200, 110, 40, 0.1] : [255, 140, 60, 0.16],
  };
}

type Ctx = CanvasRenderingContext2D;

function roundedLimb(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, r1: number, r2: number) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, angle + Math.PI / 2, angle - Math.PI / 2, true);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, angle - Math.PI / 2, angle + Math.PI / 2, true);
  ctx.closePath();
}

/** A faint dress-form silhouette for empty slots, drawn in metre space. */
function drawMannequin(ctx: Ctx, scene: Scene, colours: FigureColours) {
  const has = (slot: SlotId) => scene.layers.some((layer) => layer.slot === slot);
  ctx.save();
  ctx.fillStyle = colours.mannequin;
  ctx.strokeStyle = colours.mannequinEdge;
  ctx.lineWidth = 0.004;

  const shape = (draw: () => void) => {
    ctx.beginPath();
    draw();
    ctx.fill();
    ctx.stroke();
  };

  if (!has("head") || scene.hat) {
    const neck = scene.collar !== null ? clamp(scene.collar, 1.42, 1.56) : 1.5;
    // Under a hat or crown the head is drawn more solidly so the piece reads as worn.
    if (scene.hat) ctx.fillStyle = colours.mannequinSolid;
    shape(() => ctx.ellipse(scene.headX || 0, neck + 0.12, 0.082, 0.108, 0, 0, Math.PI * 2));
    ctx.fillStyle = colours.mannequin;
  }
  if (!has("chest")) {
    shape(() => {
      ctx.moveTo(-0.035, 1.53);
      ctx.lineTo(0.035, 1.53);
      ctx.lineTo(0.04, 1.47);
      ctx.bezierCurveTo(0.12, 1.47, 0.2, 1.46, 0.205, 1.4);
      ctx.bezierCurveTo(0.2, 1.25, 0.15, 1.12, 0.14, 1.02);
      ctx.bezierCurveTo(0.16, 0.95, 0.17, 0.9, 0.16, 0.88);
      ctx.lineTo(-0.16, 0.88);
      ctx.bezierCurveTo(-0.17, 0.9, -0.16, 0.95, -0.14, 1.02);
      ctx.bezierCurveTo(-0.15, 1.12, -0.2, 1.25, -0.205, 1.4);
      ctx.bezierCurveTo(-0.2, 1.46, -0.12, 1.47, -0.04, 1.47);
      ctx.closePath();
    });
    shape(() => {
      roundedLimb(ctx, -0.22, 1.4, -0.27, 0.98, 0.04, 0.032);
      roundedLimb(ctx, 0.22, 1.4, 0.27, 0.98, 0.04, 0.032);
    });
  }
  const bare = !has("hands") || scene.bareHands;
  if (scene.arms) {
    // Bare forearms between a short sleeve and the hand.
    for (const arm of [scene.arms.left, scene.arms.right]) {
      let to = arm.to;
      if (bare) {
        const extend = Math.max(0, ARM.wrist - arm.reach);
        to = { x: arm.from.x + arm.ux * extend, y: arm.from.y + arm.uy * extend };
      }
      if (to && Math.hypot(to.x - arm.from.x, to.y - arm.from.y) > 0.02) {
        const end = to;
        shape(() => roundedLimb(ctx, arm.from.x, arm.from.y, end.x, end.y, arm.radius, arm.radius * 0.8));
      }
      if (bare && to) {
        const end = to;
        const tilt = Math.atan2(arm.ux, -arm.uy);
        shape(() => ctx.ellipse(end.x + arm.ux * 0.06, end.y + arm.uy * 0.06, 0.035, 0.06, -tilt, 0, Math.PI * 2));
      }
    }
  } else if (bare) {
    const tips = { left: { x: -0.27, y: 0.98 }, right: { x: 0.27, y: 0.98 } };
    shape(() => {
      ctx.ellipse(tips.left.x + 0.01, tips.left.y - 0.06, 0.035, 0.06, 0.1, 0, Math.PI * 2);
      ctx.moveTo(tips.right.x - 0.01 + 0.035, tips.right.y - 0.06);
      ctx.ellipse(tips.right.x - 0.01, tips.right.y - 0.06, 0.035, 0.06, -0.1, 0, Math.PI * 2);
    });
  }
  if (!has("legs") || scene.shortLegs || scene.bareLegs) {
    const dx = scene.legsX || 0;
    shape(() => {
      roundedLimb(ctx, dx - 0.085, 0.86, dx - 0.075, 0.07, 0.07, 0.04);
      roundedLimb(ctx, dx + 0.085, 0.86, dx + 0.075, 0.07, 0.07, 0.04);
    });
  }
  ctx.restore();
}

/** Tight frame around what's actually in the scene (plus the mannequin). */
export function contentFrame(scene: Scene, pad = 0.08): Frame {
  let left = -0.32;
  let right = 0.32;
  let bottom = 0;
  let top = 1.74;
  for (const layer of scene.layers) {
    left = Math.min(left, layer.x);
    right = Math.max(right, layer.x + layer.w);
    top = Math.max(top, layer.top);
    bottom = Math.min(bottom, layer.top - layer.h);
  }
  // Keep the figure centred.
  const half = Math.max(-left, right);
  return { left: -half - pad, right: half + pad, bottom: bottom - pad, top: top + pad };
}

export interface View {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PaintOptions {
  colours?: FigureColours;
  frame?: Frame;
  /** Dim every layer but this slot. */
  highlight?: SlotId | null;
  mannequin?: boolean;
  /** Floor light and glow. */
  background?: boolean;
  glow?: boolean;
  /** Per-layer opacity, for fading new pieces in. */
  fade?: (layer: Layer) => number;
}

/** Canvas pixels ↔ metres. */
export interface Transform {
  ppm: number;
  originX: number;
  originY: number;
}

/** Paint a scene into a rectangle of a 2D context. Returns the transform for hit testing. */
export function paint(ctx: Ctx, scene: Scene, view: View, options: PaintOptions = {}): Transform {
  const colours = options.colours ?? themeColours();
  const frame = options.frame ?? FRAME;
  const frameW = frame.right - frame.left;
  const frameH = frame.top - frame.bottom;
  const ppm = Math.min(view.width / frameW, view.height / frameH);
  const originX = view.x + view.width / 2;
  const originY = view.y + view.height / 2 + ((frame.top + frame.bottom) / 2) * ppm;
  const transform = { ppm, originX, originY };

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (options.background !== false && options.glow !== false) {
    // Soft pool of light behind the figure. Fade to a transparent version of the
    // same colour (fading to transparent black turns the halo grey).
    const [r, g, b, a] = colours.glow;
    const cy = Math.max(view.y + view.height / 2, originY - 0.95 * ppm);
    const radius = Math.min(view.width, view.height) / 2;
    const glow = ctx.createRadialGradient(view.x + view.width / 2, cy, 0, view.x + view.width / 2, cy, radius);
    glow.addColorStop(0, `rgba(${r},${g},${b},${a})`);
    glow.addColorStop(0.6, `rgba(${r},${g},${b},${a * 0.4})`);
    glow.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(view.x, view.y, view.width, view.height);
  }

  if (options.background !== false) {
    // Firelight on the floor: a low, wide ellipse lit from in front.
    const [fr, fg, fb, fa] = colours.floor;
    const floorRx = Math.min(view.width / 2, 1.1 * ppm);
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.width, view.height);
    ctx.clip();
    ctx.translate(view.x + view.width / 2, originY);
    // Never taller than the space below the feet, so the light is never clipped.
    const below = view.y + view.height - originY;
    ctx.scale(1, Math.max(0.04, Math.min(0.28, (below * 0.9) / floorRx)));
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, floorRx);
    pool.addColorStop(0, `rgba(${fr},${fg},${fb},${fa})`);
    pool.addColorStop(0.5, `rgba(${fr},${fg},${fb},${fa * 0.45})`);
    pool.addColorStop(1, `rgba(${fr},${fg},${fb},0)`);
    ctx.fillStyle = pool;
    ctx.fillRect(-floorRx, -floorRx, floorRx * 2, floorRx * 2);
    ctx.restore();
  }

  // Contact shadows on the floor.
  const contact = (cx: number, rx: number, ry: number, strength = 1) => {
    ctx.save();
    ctx.translate(originX + cx * ppm, originY);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * ppm);
    g.addColorStop(0, colours.contact);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = strength;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx * ppm, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  contact(0, 0.34, 0.05);
  scene.layers
    .filter((layer) => layer.slot === "main" || layer.slot === "off")
    .forEach((layer) => contact(layer.x + layer.w / 2, Math.max(0.1, layer.w * 0.6), 0.03, 0.8));

  // Metre space: y up.
  ctx.save();
  ctx.translate(originX, originY);
  ctx.scale(ppm, -ppm);
  if (options.mannequin !== false) drawMannequin(ctx, scene, colours);
  ctx.restore();

  const blur = Math.max(2, ppm * 0.022);
  for (const layer of scene.layers) {
    const fade = options.fade ? options.fade(layer) : 1;
    if (fade <= 0) continue;
    const dim = options.highlight && options.highlight !== layer.slot ? 0.35 : 1;
    const px = originX + layer.x * ppm;
    const py = originY - layer.top * ppm;
    const pw = layer.w * ppm;
    const ph = layer.h * ppm;

    ctx.save();
    ctx.globalAlpha = fade * dim;
    ctx.shadowColor = colours.shadow;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = ppm * 0.008;
    ctx.shadowOffsetY = ppm * 0.014;
    if (layer.mirror) {
      ctx.translate(px + pw, py);
      ctx.scale(-1, 1);
      ctx.drawImage(layer.piece.canvas, 0, 0, pw, ph);
    } else {
      ctx.drawImage(layer.piece.canvas, px, py, pw, ph);
    }
    ctx.restore();
  }

  ctx.restore();
  return transform;
}

export type Hit = { slot: SlotId; name: string; empty: false; layer: Layer } | { slot: SlotId; name: null; empty: true };

/** What's under a canvas-pixel point. Empty slots hit their mannequin region. */
export function hitTest(scene: Scene, transform: Transform, x: number, y: number): Hit | null {
  const mx = (x - transform.originX) / transform.ppm;
  const my = (transform.originY - y) / transform.ppm;
  for (let i = scene.layers.length - 1; i >= 0; i--) {
    const layer = scene.layers[i]!;
    let lx = (mx - layer.x) / layer.s;
    const ly = (layer.top - my) / layer.s;
    if (lx < 0 || ly < 0 || lx >= layer.piece.w || ly >= layer.piece.h) continue;
    if (layer.mirror) lx = layer.piece.w - 1 - lx;
    if (layer.piece.alpha[Math.floor(ly) * layer.piece.w + Math.floor(lx)]! > 60) {
      return { slot: layer.slot, name: layer.name, empty: false, layer };
    }
  }

  // Empty slots: rough regions of the mannequin and the spaces beside it.
  const worn = new Set(scene.layers.map((layer) => layer.slot));
  const empty = (slot: SlotId): Hit | null => (worn.has(slot) ? null : { slot, name: null, empty: true });
  const ax = Math.abs(mx);
  const hand = (arm: { from: { x: number; y: number }; ux: number; uy: number; reach: number }) => {
    const extend = Math.max(0, ARM.wrist - arm.reach) + 0.06;
    return { x: arm.from.x + arm.ux * extend, y: arm.from.y + arm.uy * extend };
  };
  const hands = scene.arms
    ? [hand(scene.arms.left), hand(scene.arms.right)]
    : [
        { x: -0.27, y: 0.92 },
        { x: 0.27, y: 0.92 },
      ];
  if (hands.some((point) => Math.hypot(mx - point.x, my - point.y) < 0.09)) return empty("hands");
  if (my > 1.5 && my < 1.78 && ax < 0.12) return empty("head");
  if (my > 0.88 && my <= 1.5 && ax < 0.3) return empty("chest");
  if (my > 0 && my <= 0.88 && ax < 0.18) return empty("legs");
  if (my > 0 && my < 1.3 && ax > 0.38 && ax < 0.95) return empty(mx < 0 ? "main" : "off");
  return null;
}
