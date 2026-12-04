/**
 * Pixel work on RGBA buffers: strip baked drop shadows, drop stray fragments,
 * find bounds and the long axis, and measure a silhouette. No DOM, so it runs
 * in the worker, on the main thread, and in Node tests alike.
 */
import type { Axis, Box, Measurements, Point, Tip } from "./types";

type Pixels = Uint8ClampedArray | Uint8Array;

/** Semi-transparent and dark pixels are the baked drop shadow: fade them rather than cut. */
export function stripShadow(px: Pixels): void {
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3]!;
    if (a > 215 || a === 0) continue;
    const max = Math.max(px[i]!, px[i + 1]!, px[i + 2]!);
    const keep = Math.min(1, Math.max(0, (max - 22) / 30));
    px[i + 3] = Math.round(a * keep);
  }
}

/**
 * Remove leftover fragments: thin outlines of the baked shadow (upscaling tends
 * to sharpen them) and stray specks. Each connected blob is kept only if it has
 * a solid interior; separate parts of an item (a pair of boots) are solid and stay.
 */
export function dropFragments(px: Pixels, w: number, h: number): void {
  const n = w * h;
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = px[i * 4 + 3]! > 60 ? 1 : 0;
  const label = new Int32Array(n).fill(-1);
  const blobs: { area: number; interior: number }[] = [];
  const stack: number[] = [];
  for (let start = 0; start < n; start++) {
    if (!solid[start] || label[start] !== -1) continue;
    const id = blobs.length;
    let area = 0;
    let interior = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      area++;
      const x = i % w;
      const y = (i - x) / w;
      let inside = x > 0 && y > 0 && x < w - 1 && y < h - 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (!solid[j]) {
            inside = false;
            continue;
          }
          if (label[j] === -1) {
            label[j] = id;
            stack.push(j);
          }
        }
      }
      if (inside) interior++;
    }
    blobs.push({ area, interior });
  }
  if (blobs.length < 2) return;
  const biggest = Math.max(...blobs.map((blob) => blob.area));
  const keep = blobs.map((blob) => blob.area >= biggest * 0.015 && blob.interior / blob.area > 0.35);
  for (let i = 0; i < n; i++) {
    if (label[i]! >= 0 && !keep[label[i]!]) px[i * 4 + 3] = 0;
  }
  // Faint pixels (alpha ≤ 60) only survive next to something kept.
  for (let i = 0; i < n; i++) {
    if (solid[i] || px[i * 4 + 3] === 0) continue;
    const x = i % w;
    const y = (i - x) / w;
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (label[j]! >= 0 && keep[label[j]!]) {
          near = true;
          break;
        }
      }
    }
    if (!near) px[i * 4 + 3] = 0;
  }
}

/** Bounding box of pixels with alpha above threshold, or null if there are none. */
export function alphaBounds(px: Pixels, w: number, h: number, threshold = 12): Box | null {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3]! <= threshold) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/** Angle of the silhouette's long axis (radians from +x, y up) and how elongated it is. */
export function principalAxis(px: Pixels, w: number, h: number): Axis {
  let n = 0;
  let mx = 0;
  let my = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3]! > 128) {
        n++;
        mx += x;
        my += y;
      }
    }
  }
  if (!n) return { angle: Math.PI / 2, elongation: 1 };
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3]! <= 128) continue;
      const dx = x - mx;
      const dy = my - y;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
  }
  let angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (angle < 0) angle += Math.PI;
  const root = Math.hypot(sxx - syy, 2 * sxy);
  const elongation = Math.sqrt((sxx + syy + root) / Math.max(1e-6, sxx + syy - root));
  return { angle, elongation };
}

export interface Cleaned {
  /** Bounds of clearly visible pixels in the original icon (alpha > 60). */
  raw: Box | null;
  axis: Axis;
}

/** The slow part of preparing a piece. Mutates px. */
export function cleanPixels(px: Pixels, w: number, h: number): Cleaned {
  stripShadow(px);
  dropFragments(px, w, h);
  return { raw: alphaBounds(px, w, h, 60), axis: principalAxis(px, w, h) };
}

/** Measure a cropped piece from its alpha channel: sleeve ends, cuff, collar, body axes. */
export function measure(alpha: ArrayLike<number>, w: number, h: number): Measurements {
  const solid = (x: number, y: number) => alpha[y * w + x]! > 128;
  const rowFirst = new Int32Array(h).fill(-1);
  const rowLast = new Int32Array(h).fill(-1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) {
        rowFirst[y] = x;
        break;
      }
    }
    for (let x = w - 1; x >= 0; x--) {
      if (solid(x, y)) {
        rowLast[y] = x;
        break;
      }
    }
  }
  const first = (y: number) => rowFirst[y]!;
  const last = (y: number) => rowLast[y]!;

  // Sleeve ends: among rows in the upper 70%, find the outermost column, then
  // the lowest row that still reaches (nearly) that far out. For arms held out
  // that's the wrist; for arms hanging down it's the cuff at the bottom.
  const limit = Math.round(h * 0.7);
  const slack = Math.max(2, w * 0.05);
  let left = Infinity;
  let right = -Infinity;
  for (let y = 0; y < limit; y++) {
    if (first(y) < 0) continue;
    left = Math.min(left, first(y));
    right = Math.max(right, last(y));
  }
  let leftTip: Tip | null = null;
  let rightTip: Tip | null = null;
  for (let y = 0; y < limit; y++) {
    if (first(y) >= 0 && first(y) <= left + slack) leftTip = { x: first(y), y };
    if (last(y) >= 0 && last(y) >= right - slack) rightTip = { x: last(y), y };
  }

  // Cuff (top opening of a gauntlet).
  const band = Math.max(2, Math.round(h * 0.15));
  let cx = 0;
  let cn = 0;
  for (let y = 0; y < band; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) {
        cx += x;
        cn++;
      }
    }
  }
  // Which way the fingers point: compare the top and bottom of the silhouette.
  let topX = 0;
  let topN = 0;
  let botX = 0;
  let botN = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      if (y < h * 0.4) {
        topX += x;
        topN++;
      } else if (y > h * 0.6) {
        botX += x;
        botN++;
      }
    }
  }
  // Collar: the highest solid point in the central columns.
  let neck: Point | null = null;
  const c0 = Math.floor(w * 0.4);
  const c1 = Math.ceil(w * 0.6);
  for (let y = 0; y < h && !neck; y++) {
    for (let x = c0; x <= c1; x++) {
      if (solid(x, y)) {
        neck = { x: w / 2, y };
        break;
      }
    }
  }

  // Sleeve thickness at each wrist: the shorter of the horizontal and vertical
  // solid runs a little way in from the tip (works for arms held out or down).
  const runLength = (x0: number, y0: number, dx: number, dy: number) => {
    let x = x0;
    let y = y0;
    while (x >= 0 && y >= 0 && x < w && y < h && !solid(x, y)) {
      x += dx;
      y += dy;
      if (Math.abs(x - x0) + Math.abs(y - y0) > 6) return 0;
    }
    let n = 0;
    while (x >= 0 && y >= 0 && x < w && y < h && solid(x, y)) {
      x += dx;
      y += dy;
      n++;
    }
    return n;
  };
  const thickness = (tip: Tip | null, inward: number) => {
    if (!tip) return 0;
    const x = Math.round(tip.x + inward * Math.max(2, w * 0.03));
    const y = Math.max(0, tip.y - Math.round(h * 0.02));
    let up = y;
    while (up > 0 && solid(x, up - 1)) up--;
    let down = y;
    while (down < h - 1 && solid(x, down + 1)) down++;
    const vertical = solid(x, y) ? down - up + 1 : 0;
    const horizontal = runLength(x, y, inward, 0);
    const runs = [vertical, horizontal].filter((n) => n > 0);
    return runs.length ? Math.min(...runs) : 0;
  };
  if (leftTip) leftTip.thick = thickness(leftTip, 1);
  if (rightTip) rightTip.thick = thickness(rightTip, -1);

  // Width of a gauntlet's cuff opening (widest row in its top band).
  let cuffWidth = 0;
  for (let y = 0; y < band; y++) {
    if (first(y) >= 0) cuffWidth = Math.max(cuffWidth, last(y) - first(y) + 1);
  }

  // Middle of the solid run through the centre column, over a band of rows.
  const runMid = (y0: number, y1: number) => {
    let sum = 0;
    let n = 0;
    for (let y = Math.floor(h * y0); y < Math.min(h, Math.ceil(h * y1)); y++) {
      const x = Math.round(w / 2);
      if (!solid(x, y)) continue;
      let a = x;
      let b = x;
      while (a > 0 && solid(a - 1, y)) a--;
      while (b < w - 1 && solid(b + 1, y)) b++;
      sum += (a + b) / 2;
      n++;
    }
    return n ? sum / n : w / 2;
  };
  // Middle of the outline over a band of rows (outermost solid pixels).
  const spanMid = (y0: number, y1: number) => {
    let sum = 0;
    let n = 0;
    for (let y = Math.floor(h * y0); y < Math.min(h, Math.ceil(h * y1)); y++) {
      if (first(y) < 0) continue;
      sum += (first(y) + last(y)) / 2;
      n++;
    }
    return n ? sum / n : w / 2;
  };

  // Fingertips: centroid of the lowest band, for the glove's direction.
  let fx = 0;
  let fy = 0;
  let fn = 0;
  for (let y = h - band; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) {
        fx += x;
        fy += y;
        fn++;
      }
    }
  }

  // Helms: how much of the bottom is only thin straps or ties (rows under 15%
  // of the widest), so the solid part, not a dangling strap, sits on the neck.
  const hang = (() => {
    let widest = 0;
    for (let y = 0; y < h; y++) if (first(y) >= 0) widest = Math.max(widest, last(y) - first(y));
    let y = h - 1;
    let mid = 0;
    let n = 0;
    while (y > 0 && (first(y) < 0 || last(y) - first(y) < widest * 0.15)) {
      if (first(y) >= 0) {
        mid += (first(y) + last(y)) / 2;
        n++;
      }
      y--;
    }
    const share = (h - 1 - y) / h;
    // A ragged edge is not a strap, and nor are horns curling down at the sides.
    const central = n && Math.abs(mid / n - spanMid(0.4, 0.75)) < w * 0.25;
    return share > 0.1 && central ? share : 0;
  })();

  // Hats: the widest row is the brim, wherever straps or ribbons hang below it.
  const brim = (() => {
    let best = h - 1;
    let widest = -1;
    for (let y = 0; y < h; y++) {
      const width = first(y) < 0 ? -1 : last(y) - first(y);
      if (width > widest) {
        widest = width;
        best = y;
      }
    }
    return (best + 0.5) / h;
  })();

  return {
    neck,
    cuffWidth,
    fingertips: fn ? { x: fx / fn, y: fy / fn } : null,
    // Chest body axis: midway between the sleeve ends (capes and tabards make
    // the torso itself unreliable), else the torso.
    axisX: leftTip && rightTip ? (leftTip.x + rightTip.x) / 2 : runMid(0.55, 0.75),
    // Legs: midway between the waistband and the feet.
    legsAxisX: (spanMid(0, 0.08) + spanMid(0.94, 1)) / 2,
    // Head: the face band, below crests and plumes and above drapes.
    faceX: spanMid(0.4, 0.75),
    hang,
    brim,
    // Chest: middle of the collar opening, just below its highest point.
    neckX: neck ? runMid(neck.y / h, (neck.y + Math.max(2, h * 0.05)) / h) : w / 2,
    tips: { left: leftTip, right: rightTip },
    cuff: { x: cn ? cx / cn : w / 2, y: band / 2 },
    fingerDir: topN && botN ? Math.sign(botX / botN - topX / topN) : 0,
  };
}

/** Longest run of empty rows between 10% and 90% of a piece's height, as a share of it. */
export function emptyBand(piece: { alpha: ArrayLike<number>; w: number; h: number }): number {
  let best = 0;
  let run = 0;
  for (let y = Math.floor(piece.h * 0.1); y < Math.ceil(piece.h * 0.9); y++) {
    let solid = false;
    for (let x = 0, k = y * piece.w; x < piece.w; x++, k++) {
      if (piece.alpha[k]! > 128) {
        solid = true;
        break;
      }
    }
    run = solid ? 0 : run + 1;
    best = Math.max(best, run);
  }
  return best / piece.h;
}

/**
 * Separate shapes across the top rows of a piece (the top `share` of its
 * height). A garment worn from the waist starts as one band; a pair of shoes
 * or boots starts as two. Runs narrower than 4% of the width are ignored as
 * straps, laces and stray pixels.
 */
export function topShapes(piece: { alpha: ArrayLike<number>; w: number; h: number }, share = 0.15): number {
  const solid = new Array<boolean>(piece.w).fill(false);
  const rows = Math.max(1, Math.ceil(piece.h * share));
  for (let y = 0; y < rows; y++) {
    for (let x = 0, k = y * piece.w; x < piece.w; x++, k++) if (piece.alpha[k]! > 128) solid[x] = true;
  }
  const minRun = Math.max(2, piece.w * 0.04);
  let shapes = 0;
  let run = 0;
  for (let x = 0; x <= piece.w; x++) {
    if (x < piece.w && solid[x]) run++;
    else {
      if (run >= minRun) shapes++;
      run = 0;
    }
  }
  return shapes;
}

/** Width of what reaches the floor (rows 88–97% down), as a share of the piece's width. */
export function footSpan(piece: { alpha: ArrayLike<number>; w: number; h: number }): number {
  let lo = piece.w;
  let hi = -1;
  for (let y = Math.floor(piece.h * 0.88); y < piece.h * 0.97; y++) {
    for (let x = 0, k = y * piece.w; x < piece.w; x++, k++) {
      if (piece.alpha[k]! > 128) {
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
    }
  }
  return hi < 0 ? 0 : (hi - lo) / piece.w;
}
