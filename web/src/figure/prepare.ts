/** Load, clean, orient, crop and measure icons. Cached per image and orientation. */
import { iconUrl, type GameKey, type ItemRef } from "../core";
import { alphaBounds, cleanPixels, measure, type Cleaned } from "./pixels";
import type { CleanRequest, CleanResponse } from "./pixels.worker";
import type { Piece } from "./types";

interface CleanedImage extends Cleaned {
  W: number;
  H: number;
  data: ImageData;
}

type Canvas = HTMLCanvasElement;
type Ctx2D = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): Canvas {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

function context(canvas: Canvas, readBack = false): Ctx2D {
  const ctx = canvas.getContext("2d", readBack ? { willReadFrequently: true } : undefined);
  if (!ctx) throw new Error("Canvas 2D is unavailable");
  return ctx;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });
}

/* ---------- Worker, with a main-thread fallback ---------- */

interface Job {
  resolve: (value: CleanedImage) => void;
  fallback: () => void;
}

let worker: Worker | null = null;
let workerFailed =
  typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined";
const jobs = new Map<number, Job>();
let jobId = 0;

function getWorker(): Worker | null {
  if (worker || workerFailed) return worker;
  try {
    worker = new Worker(new URL("./pixels.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<CleanResponse>) => {
      const job = jobs.get(event.data.id);
      if (!job) return;
      jobs.delete(event.data.id);
      // Anything the worker can't do (Safari is picky about decoding off the page) is redone here.
      if ("error" in event.data) job.fallback();
      else {
        const { W, H, raw, axis, buffer } = event.data;
        job.resolve({ W, H, raw, axis, data: new ImageData(new Uint8ClampedArray(buffer), W, H) });
      }
    };
    worker.onerror = () => {
      // A worker that can't start (blocked by policy, old browser): fall back for good.
      workerFailed = true;
      worker = null;
      jobs.forEach((job) => job.fallback());
      jobs.clear();
    };
  } catch {
    workerFailed = true;
    worker = null;
  }
  return worker;
}

async function cleanHere(url: string): Promise<CleanedImage> {
  const image = await loadImage(url);
  const W = image.naturalWidth;
  const H = image.naturalHeight;
  const ctx = context(makeCanvas(W, H), true);
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, W, H);
  return { W, H, data, ...cleanPixels(data.data, W, H) };
}

async function clean(url: string): Promise<CleanedImage> {
  if (!getWorker()) return cleanHere(url);
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${url}`);
    const blob = await response.blob();
    return await new Promise<CleanedImage>((resolve, reject) => {
      const fallback = () => cleanHere(url).then(resolve, reject);
      const live = getWorker();
      if (!live) return fallback();
      const id = ++jobId;
      jobs.set(id, { resolve, fallback });
      live.postMessage({ id, blob } satisfies CleanRequest);
    });
  } catch {
    return cleanHere(url);
  }
}

/* ---------- Prepare ---------- */

export interface PrepareOptions {
  /** Rotate long items (weapons) so their long axis is vertical. */
  upright?: boolean;
  /** Reflect a glove across its own length: a left hand becomes a right one. */
  swapHand?: boolean;
  /** Rotate by this many radians (clockwise on screen). */
  turn?: number;
}

export type PrepareFn = (gameKey: GameKey, entry: ItemRef, options?: PrepareOptions) => Promise<Piece>;

const cache = new Map<string, Promise<Piece>>();

/** Redraw a canvas into a square big enough for any rotation, applying a transform about its centre. */
function transformed(source: Canvas, apply: (ctx: Ctx2D) => void): { canvas: Canvas; ctx: Ctx2D } {
  const w0 = source.width;
  const h0 = source.height;
  const size = Math.ceil(Math.hypot(w0, h0));
  const canvas = makeCanvas(size, size);
  const ctx = context(canvas, true);
  ctx.translate(size / 2, size / 2);
  apply(ctx);
  ctx.drawImage(source, -w0 / 2, -h0 / 2);
  return { canvas, ctx };
}

export const prepare: PrepareFn = (gameKey, entry, { upright = false, swapHand = false, turn = 0 } = {}) => {
  turn = Math.round(turn * 50) / 50;
  const key = `${gameKey}|${entry.image}|${upright ? 1 : 0}|${swapHand ? 1 : 0}|${turn}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const promise = clean(iconUrl(gameKey, entry, { hd: true }))
    .catch(() => clean(iconUrl(gameKey, entry)))
    .then((cleaned): Piece => {
      const { W, H, raw, axis } = cleaned;
      let data = cleaned.data;
      let source = makeCanvas(W, H);
      context(source, true).putImageData(data, 0, 0);

      const cropped = raw
        ? { top: raw.y <= 1, bottom: raw.y + raw.h >= H - 1, left: raw.x <= 1, right: raw.x + raw.w >= W - 1 }
        : {};

      if (swapHand) {
        // Reflect across the long axis (angle measured with y up); the axis is unchanged.
        const phi = -axis.angle;
        const result = transformed(source, (ctx) =>
          ctx.transform(Math.cos(2 * phi), Math.sin(2 * phi), Math.sin(2 * phi), -Math.cos(2 * phi), 0, 0),
        );
        source = result.canvas;
        data = result.ctx.getImageData(0, 0, source.width, source.height);
      }
      // Rotation: weapons stand upright; gloves follow the arm.
      let rotate = turn;
      if (upright && axis.elongation > 1.8) {
        // The smaller angle that makes the long axis vertical, so the end that
        // was higher in the icon (usually the grip) stays on top.
        rotate = -(Math.PI / 2 - axis.angle);
      }
      if (rotate) {
        const result = transformed(source, (ctx) => ctx.rotate(rotate));
        source = result.canvas;
        data = result.ctx.getImageData(0, 0, source.width, source.height);
      }
      // Screen angle (y down) of the long axis, pointing at its lower end:
      // for a glove, from the cuff towards the fingers.
      let ax = Math.cos(axis.angle);
      let ay = -Math.sin(axis.angle);
      if (ay < 0) {
        ax = -ax;
        ay = -ay;
      }
      const downAngle = Math.atan2(ay, ax);

      const sw = source.width;
      const sh = source.height;
      const box = alphaBounds(data.data, sw, sh);
      if (!box) throw new Error(`Empty icon: ${entry.image}`);

      const canvas = makeCanvas(box.w, box.h);
      context(canvas).drawImage(source, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
      const alpha = new Uint8ClampedArray(box.w * box.h);
      let area = 0;
      for (let y = 0; y < box.h; y++) {
        for (let x = 0; x < box.w; x++) {
          const a = data.data[((y + box.y) * sw + (x + box.x)) * 4 + 3]!;
          alpha[y * box.w + x] = a;
          if (a > 128) area++;
        }
      }

      return {
        canvas,
        alpha,
        w: box.w,
        h: box.h,
        elongation: axis.elongation,
        downAngle,
        area,
        fill: area / (box.w * box.h),
        cropped,
        name: entry.name || "",
        ...measure(alpha, box.w, box.h),
      };
    });

  cache.set(key, promise);
  promise.catch(() => cache.delete(key));
  return promise;
};
