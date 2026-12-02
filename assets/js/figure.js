/* Fashion Souls — outfit figure: composes item icons into a single dressed figure.
 *
 * Every icon is a separate studio render, so we:
 *   1. strip the rendered drop shadow (dark, semi-transparent pixels), feathered
 *      so edges stay soft;
 *   2. crop to the item and measure it (sleeve ends, cuff, finger direction,
 *      long axis for weapons);
 *   3. lay pieces out on a ~1.8 m figure in metres, using per-game proportions,
 *      hanging gauntlets from the chest piece's sleeves;
 *   4. paint them back to front with one consistent light, a contact shadow and a
 *      faint mannequin where slots are empty.
 */
(function () {
  "use strict";

  const T = window.FashionSouls;

  /* ---------------- Per-game proportions ----------------
     Heights are in metres; icons carry no real dimensions, so these are tuned by
     eye per game because each game frames its icons differently. */
  const BASE = {
    shoulder: 1.5, // top of the chest piece
    chest: 0.8, // chest piece height
    chestMinWidth: 0.46,
    chestMaxWidth: 0.95,
    legs: 0.98,
    legsMaxWidth: 0.5,
    head: 0.34,
    headMaxWidth: 0.32,
    headTop: 1.75,
    hands: 0.24,
    handAngle: 25, // degrees from vertical for forearms and gloves
    shield: 0.62,
  };
  /* ---------------- Size rules ----------------
     Pieces are sized by visible mass (the square root of their opaque area), so
     a helm with a long plume or an elbow-length gauntlet isn't shrunk to fit a
     bounding box. The result is then clamped so nothing renders too small or too
     large (metres). `mass` can be tuned per game via GAME_TUNING.massScale. */
  const SIZE_RULES = {
    head: { mass: 0.24, minH: 0.25, maxH: 0.5, minW: 0.2, maxW: 0.42 },
    // Worn over a head (hats, crowns, circlets, masks): sized to a head's width.
    worn: { width: 0.3, minH: 0.08, maxH: 0.5, minW: 0.22, maxW: 0.48 },
    hands: { mass: 0.155, minH: 0.19, maxH: 0.36, minW: 0.1, maxW: 0.29 },
    shield: { mass: 0.4, minH: 0.44, maxH: 0.78, minW: 0.26, maxW: 0.56 },
    weapon: { mass: 0.22, minH: 0.62, maxH: 1.3, minW: 0.05, maxW: 0.42 },
    compact: { mass: 0.3, minH: 0.32, maxH: 0.7, minW: 0.18, maxW: 0.5 },
  };

  /** Hard limits on rendered hands (metres), applied after every other rule. */
  const HAND_BAND = { minMass: 0.13, maxMass: 0.19, maxH: 0.36 };

  /**
   * What a headpiece's name says it is, where shape can mislead:
   * "helm" encloses the head (helms, hoods, cowls), "face" covers the face (masks, blindfolds),
   * "top" sits on the head (hats, caps, crowns, circlets, headbands).
   */
  function headKindByName(name = "") {
    const n = name.toLowerCase();
    if (/\b(crown|coronet|circlet|tiara|diadem|headband|hat|cap|kasa)\b/.test(n)) return "top";
    if (/\b(mask|blindfold|veil)\b/.test(n)) return "face";
    if (/\b(helm|hood|cowl)\b/.test(n)) return "helm"; // hoods enclose the head like helms
    return null;
  }

  /** Scale (metres per pixel) for a piece under a size rule. */
  function scaleFor(kind, piece, cfg) {
    const rule = SIZE_RULES[kind];
    const massScale = (cfg.massScale && cfg.massScale[kind]) || 1;
    const target = rule.width
      ? (rule.width * massScale) / piece.w
      : (rule.mass * massScale) / Math.sqrt(Math.max(1, piece.area));
    const lo = Math.max(rule.minH / piece.h, rule.minW / piece.w);
    const hi = Math.min(rule.maxH / piece.h, rule.maxW / piece.w);
    // Conflicting bounds (extreme aspect ratios): meet in the middle.
    if (lo > hi) return Math.sqrt(lo * hi);
    return clamp(target, lo, hi);
  }

  /**
   * Which size rule applies to a piece in a slot, and its scale.
   * Single source of truth for the figure and for tools/qa/size-audit.js.
   * @returns {{ kind: string, s: number }}
   */
  function sizePiece(slot, piece, type, cfg) {
    if (slot === "head") {
      // Worn over a head: wide (hats), sparse (crowns, masks) or short once sized
      // (caps, berets, coifs). Everything else replaces the head (helms, hoods).
      const asHead = scaleFor("head", piece, cfg);
      // Shape decides, except that anything named a helm encloses the head
      // (horns and wide brims made Gargoyle, Pumpkin and Smelter Demon helms
      // look like hats).
      const named = headKindByName(piece.name);
      const worn = named === "helm" ? false : piece.h / piece.w < 0.72 || piece.fill < 0.3 || piece.h * asHead < 0.24;
      return { kind: worn ? "worn" : "head", s: worn ? scaleFor("worn", piece, cfg) : asHead };
    }
    if (slot === "hands") return { kind: "hands", s: scaleFor("hands", piece, cfg) };
    if (slot === "main" || slot === "off") {
      if (type !== "shields" && piece.elongation > 1.8) {
        // Long weapons: length grows with how slender they are, within bounds.
        const rule = SIZE_RULES.weapon;
        const length = clamp(0.5 + 0.075 * piece.elongation, 0.72, 1.3);
        const s = clamp(length / piece.h, rule.minH / piece.h, Math.min(rule.maxH / piece.h, rule.maxW / piece.w));
        return { kind: "weapon", s };
      }
      if (type !== "shields") return { kind: "compact", s: scaleFor("compact", piece, cfg) }; // fists, bells, catalysts, guns
      return { kind: "shield", s: scaleFor("shield", piece, cfg) };
    }
    throw new Error(`No size rule for slot ${slot}`);
  }

  const GAME_TUNING = {
    // leftHandIcons: the game draws gauntlets as a left hand (thumb on the
    // upper side); they're turned into right hands so thumbs face the body.
    // alignBody: centre chest and legs on their body axes, not their bounding
    // boxes (Elden Ring icons carry capes, tassets and belts off to one side).
    eldenring: { chest: 0.84, leftHandIcons: true, handAngle: 30, alignBody: true },
    bloodborne: { chest: 1.02, shoulder: 1.52, legs: 1.0, leftHandIcons: true, handAngle: 40 },
    demonssouls: { chest: 0.84, massScale: { hands: 0.9 }, handAngle: 40 },
    ds1: { chest: 0.76, handAngle: 23 },
    ds2: { chest: 0.86, legs: 1.0, massScale: { head: 0.92 }, handAngle: 20 },
    ds3: { handAngle: 30 },
  };

  function tuning(gameKey) {
    return { ...BASE, ...(GAME_TUNING[gameKey] || {}) };
  }

  /* ---------------- Icon processing ---------------- */

  const cache = new Map();

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Could not load ${src}`));
      image.src = src;
    });
  }

  /* The pixel work (shadow, specks, bounds, axis) is the slow part of
     preparing a piece. It runs in a worker where the browser can decode and
     read images off the main thread, so taps stay instant while a new outfit
     loads; otherwise it runs here. */
  function cleanPixels(px, W, H) {
    stripShadow(px);
    dropFragments(px, W, H);
    return { raw: alphaBounds(px, W, H, 60), axis: principalAxis(px, W, H) };
  }

  let worker = null;
  let workerFailed = typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined";
  const pending = new Map();
  let jobId = 0;

  function getWorker() {
    if (worker || workerFailed) return worker;
    try {
      const source = [stripShadow, dropFragments, alphaBounds, principalAxis, cleanPixels].map(String).join("\n") + `
        self.onmessage = async (event) => {
          const { id, blob } = event.data;
          try {
            const bitmap = await createImageBitmap(blob);
            const W = bitmap.width, H = bitmap.height;
            const ctx = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
            ctx.drawImage(bitmap, 0, 0);
            bitmap.close && bitmap.close();
            const data = ctx.getImageData(0, 0, W, H);
            const { raw, axis } = cleanPixels(data.data, W, H);
            self.postMessage({ id, W, H, raw, axis, buffer: data.data.buffer }, [data.data.buffer]);
          } catch (error) {
            self.postMessage({ id, error: String(error && error.message || error) });
          }
        };`;
      worker = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" })));
      worker.onmessage = (event) => {
        const job = pending.get(event.data.id);
        if (!job) return;
        pending.delete(event.data.id);
        // Anything the worker can't do (Safari is picky about image decoding off the page) is redone here.
        if (event.data.error) job.fallback();
        else {
          const { W, H, raw, axis, buffer } = event.data;
          job.resolve({ W, H, raw, axis, data: new ImageData(new Uint8ClampedArray(buffer), W, H) });
        }
      };
      worker.onerror = () => {
        // A worker that can't start (blocked by policy, old browser): fall back for good.
        workerFailed = true;
        worker = null;
        pending.forEach((job) => job.fallback());
        pending.clear();
      };
    } catch (error) {
      workerFailed = true;
      worker = null;
    }
    return worker;
  }

  function cleanHere(url) {
    return loadImage(url).then((image) => {
      const W = image.naturalWidth;
      const H = image.naturalHeight;
      const ctx = makeCanvas(W, H).getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, W, H);
      const { raw, axis } = cleanPixels(data.data, W, H);
      return { W, H, raw, axis, data };
    });
  }

  function clean(url) {
    const w = getWorker();
    if (!w) return cleanHere(url);
    // The page fetches (Safari won't let a blob worker fetch); the worker only decodes and cleans.
    return fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load ${url}`);
        return response.blob();
      })
      .then(
        (blob) =>
          new Promise((resolve, reject) => {
            const fallback = () => cleanHere(url).then(resolve, reject);
            const live = getWorker();
            if (!live) return fallback();
            const id = ++jobId;
            pending.set(id, { resolve, reject, fallback });
            live.postMessage({ id, blob });
          })
      )
      .catch(() => cleanHere(url));
  }

  function makeCanvas(w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    return canvas;
  }

  function stripShadow(px) {
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      if (a > 215 || a === 0) continue;
      const max = Math.max(px[i], px[i + 1], px[i + 2]);
      // Semi-transparent and dark → baked drop shadow. Fade rather than cut.
      const keep = Math.min(1, Math.max(0, (max - 22) / 30));
      px[i + 3] = Math.round(a * keep);
    }
  }

  /**
   * Remove leftover fragments: thin outlines of the baked shadow (upscaling
   * tends to sharpen them) and stray specks. Each connected blob is kept only if
   * it has a solid interior; genuinely separate parts of an item (a pair of
   * boots, a loose sash) are solid and stay.
   */
  function dropFragments(px, w, h) {
    const n = w * h;
    const solid = new Uint8Array(n);
    for (let i = 0; i < n; i++) solid[i] = px[i * 4 + 3] > 60 ? 1 : 0;
    const label = new Int32Array(n).fill(-1);
    const blobs = [];
    const stack = [];
    for (let start = 0; start < n; start++) {
      if (!solid[start] || label[start] !== -1) continue;
      const id = blobs.length;
      let area = 0;
      let interior = 0;
      label[start] = id;
      stack.push(start);
      while (stack.length) {
        const i = stack.pop();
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
    // Pixels near a dropped blob (its soft edge) fade with it.
    for (let i = 0; i < n; i++) {
      if (label[i] >= 0 && !keep[label[i]]) px[i * 4 + 3] = 0;
    }
    // Faint pixels (alpha ≤ 60) only survive next to something we kept.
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
          if (label[j] >= 0 && keep[label[j]]) {
            near = true;
            break;
          }
        }
      }
      if (!near) px[i * 4 + 3] = 0;
    }
  }

  function alphaBounds(px, w, h, threshold = 12) {
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] <= threshold) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  /** Angle of the silhouette's long axis, radians from +x with y pointing up. */
  function principalAxis(px, w, h) {
    let n = 0, mx = 0, my = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) { n++; mx += x; my += y; }
    if (!n) return { angle: Math.PI / 2, elongation: 1 };
    mx /= n;
    my /= n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] <= 128) continue;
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

  /** Measure a cropped piece: sleeve ends, cuff, finger direction. */
  function measure(alpha, w, h) {
    const solid = (x, y) => alpha[y * w + x] > 128;
    const rowFirst = new Int32Array(h).fill(-1);
    const rowLast = new Int32Array(h).fill(-1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) if (solid(x, y)) { rowFirst[y] = x; break; }
      for (let x = w - 1; x >= 0; x--) if (solid(x, y)) { rowLast[y] = x; break; }
    }

    // Sleeve ends: among rows in the upper 70%, find the outermost column, then
    // the lowest row that still reaches (nearly) that far out. For arms held out
    // that's the wrist; for arms hanging down it's the cuff at the bottom.
    const limit = Math.round(h * 0.7);
    const slack = Math.max(2, w * 0.05);
    let left = Infinity;
    let right = -Infinity;
    for (let y = 0; y < limit; y++) {
      if (rowFirst[y] < 0) continue;
      left = Math.min(left, rowFirst[y]);
      right = Math.max(right, rowLast[y]);
    }
    let leftTip = null;
    let rightTip = null;
    for (let y = 0; y < limit; y++) {
      if (rowFirst[y] >= 0 && rowFirst[y] <= left + slack) leftTip = { x: rowFirst[y], y };
      if (rowLast[y] >= 0 && rowLast[y] >= right - slack) rightTip = { x: rowLast[y], y };
    }

    // Cuff (top opening of a gauntlet) and which way the fingers point.
    const band = Math.max(2, Math.round(h * 0.15));
    let cx = 0, cn = 0;
    for (let y = 0; y < band; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { cx += x; cn++; }
    let topX = 0, topN = 0, botX = 0, botN = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid(x, y)) continue;
        if (y < h * 0.4) { topX += x; topN++; }
        else if (y > h * 0.6) { botX += x; botN++; }
      }
    }
    // Collar: the highest solid point in the central columns.
    let neck = null;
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
    const runLength = (x0, y0, dx, dy) => {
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
    const thickness = (tip, inward) => {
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
      if (rowFirst[y] >= 0) cuffWidth = Math.max(cuffWidth, rowLast[y] - rowFirst[y] + 1);
    }

    // Body centre lines, for lining a chest up with its legs. Torso: the solid
    // run through the middle of the rows from 55% to 75% down (arms held out
    // and loose cape edges fall outside it). Waist: the middle of the top rows.
    const runMid = (y0, y1) => {
      let sum = 0, n = 0;
      for (let y = Math.floor(h * y0); y < Math.min(h, Math.ceil(h * y1)); y++) {
        let x = Math.round(w / 2);
        if (!solid(x, y)) continue;
        let a = x, b = x;
        while (a > 0 && solid(a - 1, y)) a--;
        while (b < w - 1 && solid(b + 1, y)) b++;
        sum += (a + b) / 2;
        n++;
      }
      return n ? sum / n : w / 2;
    };
    // Middle of the outline over a band of rows (outermost solid pixels).
    const spanMid = (y0, y1) => {
      let sum = 0, n = 0;
      for (let y = Math.floor(h * y0); y < Math.min(h, Math.ceil(h * y1)); y++) {
        if (rowFirst[y] < 0) continue;
        sum += (rowFirst[y] + rowLast[y]) / 2;
        n++;
      }
      return n ? sum / n : w / 2;
    };

    // Fingertips: centroid of the lowest band, for the glove's direction.
    let fx = 0, fy = 0, fn = 0;
    for (let y = h - band; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { fx += x; fy += y; fn++; }

    return {
      neck,
      cuffWidth,
      fingertips: fn ? { x: fx / fn, y: fy / fn } : null,
      // Body axis. Chest: midway between the sleeve ends (the arms are posed
      // symmetrically; capes and tabards make the torso itself unreliable),
      // else the torso. Legs: midway between the waistband and the feet.
      axisX:
        leftTip && rightTip
          ? (leftTip.x + rightTip.x) / 2
          : runMid(0.55, 0.75),
      legsAxisX: (spanMid(0, 0.08) + spanMid(0.94, 1)) / 2,
      // Head: the face band, below crests and plumes and above drapes.
      faceX: spanMid(0.4, 0.75),
      // Helms: how much of the bottom is only thin straps or ties (rows under 15% of
      // the widest), so the solid part, not a dangling strap, sits on the neck.
      hang: (() => {
        let widest = 0;
        for (let y = 0; y < h; y++) if (rowFirst[y] >= 0) widest = Math.max(widest, rowLast[y] - rowFirst[y]);
        let y = h - 1, mid = 0, n = 0;
        while (y > 0 && (rowFirst[y] < 0 || rowLast[y] - rowFirst[y] < widest * 0.15)) {
          if (rowFirst[y] >= 0) { mid += (rowFirst[y] + rowLast[y]) / 2; n++; }
          y--;
        }
        const hang = (h - 1 - y) / h;
        // A ragged edge is not a strap, and nor are horns curling down at the sides.
        const central = n && Math.abs(mid / n - spanMid(0.4, 0.75)) < w * 0.25;
        return hang > 0.1 && central ? hang : 0;
      })(),
      // Hats: the widest row is the brim, wherever straps or ribbons hang below it.
      brim: (() => {
        let best = h - 1, widest = -1;
        for (let y = 0; y < h; y++) {
          const width = rowFirst[y] < 0 ? -1 : rowLast[y] - rowFirst[y];
          if (width > widest) { widest = width; best = y; }
        }
        return (best + 0.5) / h;
      })(),
      // Chest: middle of the collar opening, just below its highest point.
      neckX: neck ? runMid(neck.y / h, (neck.y + Math.max(2, h * 0.05)) / h) : w / 2,
      tips: { left: leftTip, right: rightTip },
      cuff: { x: cn ? cx / cn : w / 2, y: band / 2 },
      fingerDir: topN && botN ? Math.sign(botX / botN - topX / topN) : 0,
    };
  }

  /**
   * Prepare an icon for compositing. Cached per image (+ orientation).
   * @param {boolean} upright  rotate long items (weapons) so their long axis is vertical
   * @param {boolean} swapHand  reflect a glove across its own length, turning a
   *   left hand into a right one: fingers stay put, the thumb changes side
   * @param {number} turn  rotate by this many radians (clockwise on screen)
   */
  function prepare(gameKey, entry, { upright = false, swapHand = false, turn = 0 } = {}) {
    turn = Math.round(turn * 50) / 50;
    const key = `${gameKey}|${entry.image}|${upright ? 1 : 0}|${swapHand ? 1 : 0}|${turn}`;
    if (cache.has(key)) return cache.get(key);

    const promise = clean(T.iconUrl(gameKey, entry, { hd: true }))
      .catch(() => clean(T.iconUrl(gameKey, entry)))
      .then((cleaned) => {
      const { W, H, raw, axis } = cleaned;
      let data = cleaned.data;
      let source = makeCanvas(W, H);
      let sctx = source.getContext("2d", { willReadFrequently: true });
      sctx.putImageData(data, 0, 0);

      // Which sides of the icon frame the item is cut off by.
      const cropped = raw
        ? { top: raw.y <= 1, bottom: raw.y + raw.h >= H - 1, left: raw.x <= 1, right: raw.x + raw.w >= W - 1 }
        : {};

      if (swapHand) {
        // Reflect across the long axis (angle is measured with y up). The
        // axis itself is unchanged by the reflection.
        const phi = -axis.angle;
        const size = Math.ceil(Math.hypot(W, H));
        const flipped = makeCanvas(size, size);
        const fctx = flipped.getContext("2d", { willReadFrequently: true });
        fctx.translate(size / 2, size / 2);
        fctx.transform(Math.cos(2 * phi), Math.sin(2 * phi), Math.sin(2 * phi), -Math.cos(2 * phi), 0, 0);
        fctx.drawImage(source, -W / 2, -H / 2);
        source = flipped;
        sctx = fctx;
        data = fctx.getImageData(0, 0, size, size);
      }
      // Rotation: weapons stand upright; gloves follow the arm.
      let rotate = turn;
      if (upright && axis.elongation > 1.8) {
        // The smaller angle that makes the long axis vertical, so the end that
        // was higher in the icon (usually the grip) stays on top.
        rotate = -(Math.PI / 2 - axis.angle);
      }
      if (rotate) {
        const w0 = source.width;
        const h0 = source.height;
        const size = Math.ceil(Math.hypot(w0, h0));
        const rotated = makeCanvas(size, size);
        const rctx = rotated.getContext("2d", { willReadFrequently: true });
        rctx.translate(size / 2, size / 2);
        rctx.rotate(rotate);
        rctx.drawImage(source, -w0 / 2, -h0 / 2);
        source = rotated;
        sctx = rctx;
        data = rctx.getImageData(0, 0, size, size);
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
      canvas.getContext("2d").drawImage(source, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
      const alpha = new Uint8ClampedArray(box.w * box.h);
      let area = 0;
      for (let y = 0; y < box.h; y++) {
        for (let x = 0; x < box.w; x++) {
          const a = data.data[((y + box.y) * sw + (x + box.x)) * 4 + 3];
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
  }

  /* ---------------- Layout ---------------- */

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /**
   * Build a scene: positioned layers in metres (x right, y up, origin on the floor
   * at the figure's centre). Missing pieces are skipped.
   * @param {object} outfit  slotId → { name, image, type }
   */
  async function compose(gameKey, outfit) {
    const cfg = tuning(gameKey);
    const isWeapon = (entry) => entry && entry.type !== "shields";

    const jobs = {};
    for (const slot of ["head", "chest", "hands", "legs"]) {
      if (outfit[slot]) jobs[slot] = prepare(gameKey, outfit[slot], { swapHand: slot === "hands" && cfg.leftHandIcons });
    }
    for (const slot of ["main", "off"]) {
      if (outfit[slot]) jobs[slot] = prepare(gameKey, outfit[slot], { upright: isWeapon(outfit[slot]) });
    }
    const pieces = {};
    await Promise.all(
      Object.entries(jobs).map(([slot, job]) =>
        job.then(
          (piece) => (pieces[slot] = piece),
          (error) => console.warn(error)
        )
      )
    );

    const layers = [];
    const add = (slot, piece, x, top, s, mirror = false) => {
      layers.push({ slot, name: outfit[slot].name, piece, x, top, s, mirror, w: piece.w * s, h: piece.h * s });
      return layers[layers.length - 1];
    };

    // Held items stand on the floor either side of the figure.
    for (const [slot, side] of [["main", -1], ["off", 1]]) {
      const piece = pieces[slot];
      if (!piece) continue;
      const { s } = sizePiece(slot, piece, outfit[slot].type, cfg);
      const centre = side * 0.6;
      add(slot, piece, centre - (piece.w * s) / 2, piece.h * s, s);
    }

    let shortLegs = false;
    if (pieces.legs) {
      const p = pieces.legs;
      // Icons cut off by the frame are wide for their height; don't shrink them.
      const s = p.cropped.top || p.cropped.left || p.cropped.right ? cfg.legs / p.h : Math.min(cfg.legs / p.h, cfg.legsMaxWidth / p.w);
      if (p.h * s < 0.72) {
        // Skirts, waistcloths and loincloths: hang from the waist, legs showing below.
        add("legs", p, (-p.w * s) / 2, cfg.legs + 0.02, s);
        shortLegs = true;
      } else {
        add("legs", p, (-p.w * s) / 2, p.h * s, s);
      }
    }

    let sleeves = null;
    let collar = null;
    if (pieces.chest) {
      const p = pieces.chest;
      // Height sets the scale, within sensible shoulder widths, so a long robe
      // (narrow icon) grows downwards rather than shrinking.
      const s = clamp(cfg.chest / p.h, cfg.chestMinWidth / p.w, cfg.chestMaxWidth / p.w);
      // Centre the chest on its body axis, not its bounding box.
      const align = cfg.alignBody ? WAIST_ALIGN : 0;
      const layer = add("chest", p, -clamp(p.axisX * s, p.w * s * 0.5 - align, p.w * s * 0.5 + align), cfg.shoulder, s);
      const toWorld = (pt) => pt && { x: layer.x + (pt.x + 0.5) * s, y: layer.top - (pt.y + 0.5) * s, thick: (pt.thick || 0) * s };
      const left = toWorld(p.tips.left);
      const right = toWorld(p.tips.right);
      if (left && right && right.x - left.x > 0.3) sleeves = { left, right };
      if (p.neck) collar = layer.top - (p.neck.y + 0.5) * s;

      // Close any gap at the waist: if the legs stop short of the chest's hem,
      // grow them (from the floor up) until they tuck under it, within limits.
      const legs = layers.find((entry) => entry.slot === "legs");
      const hem = layer.top - layer.h;
      if (legs && !shortLegs && legs.top < hem + 0.05) {
        const lp = legs.piece;
        const grown = Math.min((hem + 0.06) / lp.h, 1.25 / lp.h, 0.8 / lp.w);
        if (grown > legs.s) {
          legs.s = grown;
          legs.w = lp.w * grown;
          legs.h = lp.h * grown;
          legs.x = -legs.w / 2;
          legs.top = legs.h;
        }
      }
      // Line the legs' axis up under the chest's. A flap, belt or cape makes
      // a piece's bounding box a poor guide to where the body is.
      if (legs && !shortLegs && cfg.alignBody) {
        const torso = layer.x + p.axisX * s;
        const waist = legs.x + legs.piece.legsAxisX * legs.s;
        legs.x += clamp(torso - waist, -WAIST_ALIGN, WAIST_ALIGN);
      }
    }

    // The head sits over the collar, kept near the body's centre line in
    // case a one-sided collar or hood throws the reading.
    let hat = false;
    let headX = 0;
    const chestForHead = layers.find((entry) => entry.slot === "chest");
    if (chestForHead) {
      const cp = chestForHead.piece;
      const axis = chestForHead.x + cp.axisX * chestForHead.s;
      headX = clamp(chestForHead.x + cp.neckX * chestForHead.s, axis - HEAD_ALIGN, axis + HEAD_ALIGN);
    }
    if (pieces.head) {
      const p = pieces.head;
      // Hats (wide and short) and sparse pieces (crowns, circlets, masks, open
      // helms) are worn over a head, so the mannequin's head stays visible.
      const sized = sizePiece("head", p, "head", cfg);
      const kind = sized.kind;
      let s = sized.s;
      hat = kind === "worn";
      // A helm can't outweigh the body: at most half the chest piece's mass, so
      // narrow chests don't end up with oversized heads.
      const chestLayer = layers.find((entry) => entry.slot === "chest");
      if (!hat && chestLayer) {
        const chestMass = Math.sqrt(chestLayer.piece.area) * chestLayer.s;
        s = Math.min(s, (0.5 * chestMass) / Math.sqrt(Math.max(1, p.area)));
      }
      const wide = p.h / p.w < 0.72 || p.h * s < 0.2;
      let top;
      if (hat) {
        const h = p.h * s;
        const named = headKindByName(p.name);
        if (named === "face") top = 1.53 + h; // masks and blindfolds cover the face
        else if (wide) top = 1.66 + h * 0.55; // brim sits at the brow
        else if (p.h / p.w > 1.5 && named !== "top") top = 1.53 + h; // tall masks cover the face
        // Crowns and tall hats sit on top. A brim well above the bottom means straps hang
        // below it; a brim in the upper half is antlers or horns, not a brim.
        else top = 1.64 + h * (p.brim > 0.5 ? Math.min(1, p.brim + 0.04) : 1);
      } else {
        // Tuck the helm into the collar.
        // An odd chest can read its collar far too low or high; keep to where a neck can be.
        // Without a chest, sit on the mannequin's neck, so short wide helms don't float.
        const neckLine = collar !== null ? clamp(collar, 1.4, 1.56) : cfg.headTop - 0.25;
        // Straps and ties below a helm don't count, though horns curling down from a wide
        // helm (Smelter Demon) and beards or ties on a mask are part of the look.
        const strap = wide || headKindByName(p.name) === "face" ? 0 : p.hang || 0;
        const bottom = neckLine - p.h * s * (0.16 + strap);
        top = clamp(bottom + p.h * s, 1.6, 1.98);
      }
      // Centre the face (not the crest, plume or drape) over the collar;
      // hats and crowns centre on their brim over the mannequin's head.
      add("head", p, headX - (hat ? p.w / 2 : p.faceX) * s, top, s);
    }

    // Arms: chest icons are posed with arms angled out and down, but many
    // sleeves stop at the elbow or the shoulder. Follow each arm from the
    // shoulder through its sleeve end, so hands land at arm's length instead
    // of wherever the sleeve happens to stop.
    const arms = sleeves && armsFrom(sleeves, cfg);

    if (pieces.hands) {
      const p = pieces.hands;
      const base = sizePiece("hands", p, "hands", cfg).s;
      let s = base;
      // Not lost in the sleeve: the cuff should fill at least ~70% of the
      // sleeve's thickness at the wrist. A hand comes out of a wide sleeve, it
      // doesn't fill it, so the boost is capped at 1.35x.
      if (sleeves && p.cuffWidth > 0) {
        const sleeve = Math.max(sleeves.left.thick, sleeves.right.thick);
        if (sleeve > 0) s = Math.min(Math.max(s, (sleeve * 0.7) / p.cuffWidth), base * 1.35);
      }
      // Final guard on hand size, whatever the rules above did.
      const handMass = Math.sqrt(Math.max(1, p.area));
      s = clamp(s, HAND_BAND.minMass / handMass, Math.min(HAND_BAND.maxMass / handMass, HAND_BAND.maxH / p.h));
      // Turn each glove so it runs along its arm. Gloves are prepared pointing
      // down and out to the left (the left-hand side of the figure) and
      // mirrored for the right. Sizing above used the unturned icon, and
      // rotation keeps pixel size, so turning never changes a glove's size.
      const swapHand = Boolean(cfg.leftHandIcons);
      const rad = (cfg.handAngle * Math.PI) / 180;
      const turned = await Promise.all(
        [-1, 1].map(() => {
          // Screen angle for a glove on the left: out (−x) and down (+y).
          const target = Math.atan2(Math.cos(rad), -Math.sin(rad));
          // The glove's own direction, cuff to fingertips (its outline's long
          // axis is skewed by flared cuffs and spread fingers).
          const own = p.fingertips
            ? Math.atan2(p.fingertips.y - p.cuff.y, p.fingertips.x - p.cuff.x)
            : p.downAngle;
          let turn = target - own;
          turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          return prepare(gameKey, outfit.hands, { swapHand, turn }).catch(() => p);
        })
      );
      for (const side of [-1, 1]) {
        const g = turned[side < 0 ? 0 : 1];
        // Fingers point away from the body: as prepared on the left, mirrored on the right.
        const mirror = side > 0;
        const cuffX = (mirror ? g.w - g.cuff.x : g.cuff.x) * s;
        let tip = sleeves ? (side < 0 ? sleeves.left : sleeves.right) : { x: side * 0.27, y: 1.0 };
        if (arms) {
          // Fingertips at arm's length: a short glove moves down the arm, an
          // elbow-length gauntlet already reaches and stays at the sleeve.
          const arm = side < 0 ? arms.left : arms.right;
          // Glove length from cuff to fingertips, however the icon is angled.
          const below = Math.hypot(p.h - p.cuff.y, p.w * 0.5) * s;
          const extend = Math.max(0, ARM.fingertips - below - arm.reach);
          tip = { x: tip.x + arm.ux * extend, y: tip.y + arm.uy * extend };
          arm.to = { x: tip.x, y: tip.y };
          // The bare forearm is as thick as the glove's cuff opening.
          if (p.cuffWidth > 0) arm.radius = clamp(p.cuffWidth * s * 0.32, 0.026, 0.05);
        }
        const anchorX = tip.x - side * 0.025;
        add("hands", g, anchorX - cuffX, tip.y + g.cuff.y * s + 0.015, s, mirror);
      }
    }

    // Paint order: held items, legs, chest, head, hands.
    const order = { main: 0, off: 0, legs: 1, chest: 2, head: 3, hands: 4 };
    layers.sort((a, b) => order[a.slot] - order[b.slot]);
    // Sparse hand pieces (bracelets, cuffs, wraps) leave the hand showing.
    const bareHands = Boolean(pieces.hands && pieces.hands.fill < 0.3);
    // Shorts and shoes with bare legs between (or shoes alone): an empty band
    // across the legs icon, so the mannequin's legs show through it.
    const bareLegs = Boolean(pieces.legs && !shortLegs && emptyBand(pieces.legs) > 0.12);
    // Where the legs piece's axis ended up, so mannequin legs drawn through it line up.
    const legsLayer = layers.find((entry) => entry.slot === "legs");
    const legsX = bareLegs ? legsLayer.x + legsLayer.piece.legsAxisX * legsLayer.s : 0;
    return { gameKey, layers, sleeves, arms, collar, hat, bareHands, shortLegs, bareLegs, legsX, headX, outfit, cfg };
  }

  /** Longest run of empty rows between 10% and 90% of a piece's height, as a share of it. */
  function emptyBand(piece) {
    let best = 0, run = 0;
    for (let y = Math.floor(piece.h * 0.1); y < Math.ceil(piece.h * 0.9); y++) {
      let solid = false;
      for (let x = 0, k = y * piece.w; x < piece.w; x++, k++) {
        if (piece.alpha[k] > 128) {
          solid = true;
          break;
        }
      }
      run = solid ? 0 : run + 1;
      best = Math.max(best, run);
    }
    return best / piece.h;
  }

  /** Largest distance (metres) the head follows the collar away from the body's centre line. */
  const HEAD_ALIGN = 0.03;

  /** Largest sideways shift (metres) when lining legs up under a chest. */
  const WAIST_ALIGN = 0.05;

  /* Arm geometry (metres). The shoulder joint sits a little below and inside
     the top of the chest piece; the wrist is ARM.wrist from it and the
     fingertips ARM.fingertips, measured along the arm. */
  const ARM = { shoulderX: 0.19, shoulderDrop: 0.08, wrist: 0.5, fingertips: 0.68 };

  function armsFrom(sleeves, cfg) {
    const side = (tip, sign) => {
      const shoulder = { x: sign * ARM.shoulderX, y: cfg.shoulder - ARM.shoulderDrop };
      const dx = (tip.x - shoulder.x) * sign;
      const dy = shoulder.y - tip.y;
      const reach = Math.hypot(dx, dy);
      // The forearm and hand follow the game's pose (GAME_TUNING.handAngle):
      // the angle its icons draw the arms at, from hanging straight down.
      const angle = cfg.handAngle;
      const rad = (angle * Math.PI) / 180;
      const ux = sign * Math.sin(rad);
      const uy = -Math.cos(rad);
      const radius = clamp((tip.thick || 0.08) * 0.32, 0.026, 0.042);
      return { from: { x: tip.x, y: tip.y }, to: null, ux, uy, reach, radius };
    };
    return { left: side(sleeves.left, -1), right: side(sleeves.right, 1) };
  }

  /* ---------------- Painting ---------------- */

  function themeColours() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    const light = T.currentTheme() === "light";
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
      // Firelight pooling on the floor around the feet (background only).
      floor: light ? [200, 110, 40, 0.1] : [255, 140, 60, 0.16],
    };
  }

  function roundedLimb(ctx, x1, y1, x2, y2, r1, r2) {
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

  /** A faint dress-form silhouette for empty slots (drawn in metre space). */
  function drawMannequin(ctx, scene, colours) {
    const has = (slot) => scene.layers.some((layer) => layer.slot === slot);
    ctx.save();
    ctx.fillStyle = colours.mannequin;
    ctx.strokeStyle = colours.mannequinEdge;
    ctx.lineWidth = 0.004;

    const shape = (draw) => {
      ctx.beginPath();
      draw();
      ctx.fill();
      ctx.stroke();
    };

    if (!has("head") || scene.hat) {
      const neck = scene.collar !== null && scene.collar !== undefined ? clamp(scene.collar, 1.42, 1.56) : 1.5;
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
          shape(() => roundedLimb(ctx, arm.from.x, arm.from.y, to.x, to.y, arm.radius, arm.radius * 0.8));
        }
        if (bare) {
          const tilt = Math.atan2(arm.ux, -arm.uy);
          shape(() => ctx.ellipse(to.x + arm.ux * 0.06, to.y + arm.uy * 0.06, 0.035, 0.06, -tilt, 0, Math.PI * 2));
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

  /** Default framing: the figure plus held items, with a little air. */
  const FRAME = { left: -0.98, right: 0.98, bottom: -0.06, top: 1.86 };

  /**
   * Paint a scene into a rectangle of a 2D context.
   * @param {object} view { x, y, width, height } in canvas pixels
   * @param {object} options { highlight: slot | null, mannequin: bool, background: bool, fade: (layer) => 0..1 }
   * @returns transform info used for hit testing
   */
  /** Tight frame around what's actually in the scene (plus the mannequin). */
  function contentFrame(scene, pad = 0.08) {
    let left = -0.32, right = 0.32, bottom = 0, top = 1.74;
    scene.layers.forEach((layer) => {
      left = Math.min(left, layer.x);
      right = Math.max(right, layer.x + layer.w);
      top = Math.max(top, layer.top);
      bottom = Math.min(bottom, layer.top - layer.h);
    });
    // Keep the figure centred.
    const half = Math.max(-left, right);
    return { left: -half - pad, right: half + pad, bottom: bottom - pad, top: top + pad };
  }

  function paint(ctx, scene, view, options = {}) {
    const colours = options.colours || themeColours();
    const frame = options.frame || FRAME;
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
      // Soft pool of light behind the figure.
      // Fade to a transparent version of the same colour (fading to transparent
      // black turns the halo grey), and stay inside the view so there are no edges.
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
    const contact = (cx, rx, ry, strength = 1) => {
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

  /** Which layer is under a canvas-pixel point; empty slots hit their mannequin region. */
  function hitTest(scene, transform, x, y) {
    const mx = (x - transform.originX) / transform.ppm;
    const my = (transform.originY - y) / transform.ppm;
    for (let i = scene.layers.length - 1; i >= 0; i--) {
      const layer = scene.layers[i];
      let lx = (mx - layer.x) / layer.s;
      const ly = (layer.top - my) / layer.s;
      if (lx < 0 || ly < 0 || lx >= layer.piece.w || ly >= layer.piece.h) continue;
      if (layer.mirror) lx = layer.piece.w - 1 - lx;
      if (layer.piece.alpha[Math.floor(ly) * layer.piece.w + Math.floor(lx)] > 60) return layer;
    }

    // Empty slots: rough regions of the mannequin and the spaces beside it.
    const worn = new Set(scene.layers.map((layer) => layer.slot));
    const empty = (slot) => !worn.has(slot) && { slot, name: null, empty: true };
    const ax = Math.abs(mx);
    const hand = (arm) => {
      const extend = Math.max(0, ARM.wrist - arm.reach) + 0.06;
      return { x: arm.from.x + arm.ux * extend, y: arm.from.y + arm.uy * extend };
    };
    const hands = scene.arms
      ? [hand(scene.arms.left), hand(scene.arms.right)]
      : [{ x: -0.27, y: 0.92 }, { x: 0.27, y: 0.92 }];
    const nearHand = hands.some((point) => Math.hypot(mx - point.x, my - point.y) < 0.09);
    if (nearHand) return empty("hands") || null;
    if (my > 1.5 && my < 1.78 && ax < 0.12) return empty("head") || null;
    if (my > 0.88 && my <= 1.5 && ax < 0.3) return empty("chest") || null;
    if (my > 0 && my <= 0.88 && ax < 0.18) return empty("legs") || null;
    if (my > 0 && my < 1.3 && ax > 0.38 && ax < 0.95) return empty(mx < 0 ? "main" : "off") || null;
    return null;
  }

  /* ---------------- Live view widget ---------------- */

  /**
   * Mount an interactive figure into a container. Re-renders on resize, theme and
   * outfit changes, fades new pieces in, and reports hover/click by slot.
   */
  function mount(container, { gameKey, outfit, onSelect, onHover, interactive = true, fit = "fixed" } = {}) {
    const canvas = document.createElement("canvas");
    canvas.className = "figure-canvas";
    container.append(canvas);
    const ctx = canvas.getContext("2d");

    let scene = { layers: [], sleeves: null };
    let transform = null;
    let highlight = null;
    let token = 0;
    const born = new Map();
    let animating = false;

    function size() {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      draw();
    }

    const fade = (layer) => {
      const t0 = born.get(layer);
      if (t0 === undefined) return 1;
      return Math.min(1, (performance.now() - t0) / 260);
    };

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const frame = fit === "content" ? contentFrame(scene, 0.06) : FRAME;
      transform = paint(ctx, scene, { x: 0, y: 0, width: canvas.width, height: canvas.height }, { highlight, fade, frame, background: fit !== "content" });
      const pending = scene.layers.some((layer) => fade(layer) < 1);
      if (pending && !animating) {
        animating = true;
        requestAnimationFrame(() => {
          animating = false;
          draw();
        });
      }
    }

    async function update() {
      const mine = ++token;
      const previous = new Set(scene.layers.map((layer) => `${layer.slot}|${layer.name}`));
      const next = await compose(gameKey, outfit.get());
      if (mine !== token) return;
      const now = performance.now();
      next.layers.forEach((layer) => {
        if (!previous.has(`${layer.slot}|${layer.name}`)) born.set(layer, now);
      });
      scene = next;
      container.classList.toggle("is-empty", scene.layers.length === 0);
      draw();
    }

    if (interactive) {
      canvas.addEventListener("pointermove", (event) => {
        if (!transform) return;
        const rect = canvas.getBoundingClientRect();
        const ratio = canvas.width / rect.width;
        const layer = hitTest(scene, transform, (event.clientX - rect.left) * ratio, (event.clientY - rect.top) * ratio);
        const slot = layer && !layer.empty ? layer.slot : null;
        canvas.style.cursor = layer ? "pointer" : "";
        if (slot !== highlight) {
          highlight = slot;
          draw();
        }
        onHover && onHover(layer, event);
      });
      canvas.addEventListener("pointerleave", () => {
        highlight = null;
        draw();
        onHover && onHover(null);
      });
      canvas.addEventListener("click", (event) => {
        if (!transform) return;
        const rect = canvas.getBoundingClientRect();
        const ratio = canvas.width / rect.width;
        const layer = hitTest(scene, transform, (event.clientX - rect.left) * ratio, (event.clientY - rect.top) * ratio);
        onSelect && onSelect(layer ? layer.slot : null, event);
      });
    }

    new ResizeObserver(size).observe(container);
    document.addEventListener("fashionsouls:theme", draw);
    outfit.subscribe(update);
    update();

    return {
      canvas,
      get scene() {
        return scene;
      },
      redraw: draw,
      update,
      setHighlight(slot) {
        if (slot === highlight) return;
        highlight = slot;
        draw();
      },
    };
  }

  T.Figure = { prepare, compose, paint, hitTest, mount, themeColours, contentFrame, scaleFor, sizePiece, SIZE_RULES, FRAME, tuning };
})();
