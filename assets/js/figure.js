/* Tincture — outfit figure: composes item icons into a single dressed figure.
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

  const T = window.Tincture;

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
    shield: 0.62,
  };
  const GAME_TUNING = {
    eldenring: { chest: 0.84 },
    bloodborne: { chest: 1.02, shoulder: 1.52, legs: 1.0 },
    demonssouls: { chest: 0.84, hands: 0.2 },
    ds1: { chest: 0.76 },
    ds2: { chest: 0.86, legs: 1.0 },
    ds3: {},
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

  function makeCanvas(w, h) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    return canvas;
  }

  function stripShadow(ctx, w, h) {
    const data = ctx.getImageData(0, 0, w, h);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      if (a > 215 || a === 0) continue;
      const max = Math.max(px[i], px[i + 1], px[i + 2]);
      // Semi-transparent and dark → baked drop shadow. Fade rather than cut.
      const keep = Math.min(1, Math.max(0, (max - 22) / 30));
      px[i + 3] = Math.round(a * keep);
    }
    ctx.putImageData(data, 0, 0);
    return data;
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

    return {
      neck,
      tips: { left: leftTip, right: rightTip },
      cuff: { x: cn ? cx / cn : w / 2, y: band / 2 },
      fingerDir: topN && botN ? Math.sign(botX / botN - topX / topN) : 0,
    };
  }

  /**
   * Prepare an icon for compositing. Cached per image (+ orientation).
   * @param {boolean} upright  rotate long items (weapons) so their long axis is vertical
   */
  function prepare(gameKey, entry, { upright = false } = {}) {
    const key = `${gameKey}|${entry.image}|${upright ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);

    const promise = loadImage(T.iconUrl(gameKey, entry, { hd: true }))
      .catch(() => loadImage(T.iconUrl(gameKey, entry)))
      .then((image) => {
      const W = image.naturalWidth;
      const H = image.naturalHeight;
      let source = makeCanvas(W, H);
      let sctx = source.getContext("2d", { willReadFrequently: true });
      sctx.drawImage(image, 0, 0);
      let data = stripShadow(sctx, W, H);

      // Which sides of the icon frame the item is cut off by.
      const raw = alphaBounds(data.data, W, H, 60);
      const cropped = raw
        ? { top: raw.y <= 1, bottom: raw.y + raw.h >= H - 1, left: raw.x <= 1, right: raw.x + raw.w >= W - 1 }
        : {};

      let axis = principalAxis(data.data, W, H);
      if (upright && axis.elongation > 1.8) {
        // Rotate by the smaller angle that makes the long axis vertical, so the end
        // that was higher in the icon (usually the grip) stays on top.
        const turn = Math.PI / 2 - axis.angle;
        const size = Math.ceil(Math.hypot(W, H));
        const rotated = makeCanvas(size, size);
        const rctx = rotated.getContext("2d", { willReadFrequently: true });
        rctx.translate(size / 2, size / 2);
        rctx.rotate(-turn);
        rctx.drawImage(source, -W / 2, -H / 2);
        source = rotated;
        sctx = rctx;
        data = rctx.getImageData(0, 0, size, size);
      }

      const sw = source.width;
      const sh = source.height;
      const box = alphaBounds(data.data, sw, sh);
      if (!box) throw new Error(`Empty icon: ${entry.image}`);

      const canvas = makeCanvas(box.w, box.h);
      canvas.getContext("2d").drawImage(source, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
      const alpha = new Uint8ClampedArray(box.w * box.h);
      for (let y = 0; y < box.h; y++) {
        for (let x = 0; x < box.w; x++) {
          alpha[y * box.w + x] = data.data[((y + box.y) * sw + (x + box.x)) * 4 + 3];
        }
      }

      return {
        canvas,
        alpha,
        w: box.w,
        h: box.h,
        elongation: axis.elongation,
        cropped,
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
      if (outfit[slot]) jobs[slot] = prepare(gameKey, outfit[slot]);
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
      let s;
      if (isWeapon(outfit[slot]) && piece.elongation > 1.8) {
        const length = clamp(0.5 + 0.075 * piece.elongation, 0.72, 1.3);
        s = length / piece.h;
        s = Math.min(s, 0.42 / piece.w);
      } else {
        s = Math.min(cfg.shield / piece.h, 0.5 / piece.w);
      }
      const centre = side * 0.6;
      add(slot, piece, centre - (piece.w * s) / 2, piece.h * s, s);
    }

    if (pieces.legs) {
      const p = pieces.legs;
      // Icons cut off by the frame are wide for their height; don't shrink them.
      const s = p.cropped.top || p.cropped.left || p.cropped.right ? cfg.legs / p.h : Math.min(cfg.legs / p.h, cfg.legsMaxWidth / p.w);
      add("legs", p, (-p.w * s) / 2, p.h * s, s);
    }

    let sleeves = null;
    let collar = null;
    if (pieces.chest) {
      const p = pieces.chest;
      // Height sets the scale, within sensible shoulder widths, so a long robe
      // (narrow icon) grows downwards rather than shrinking.
      const s = clamp(cfg.chest / p.h, cfg.chestMinWidth / p.w, cfg.chestMaxWidth / p.w);
      const layer = add("chest", p, (-p.w * s) / 2, cfg.shoulder, s);
      const toWorld = (pt) => pt && { x: layer.x + (pt.x + 0.5) * s, y: layer.top - (pt.y + 0.5) * s };
      const left = toWorld(p.tips.left);
      const right = toWorld(p.tips.right);
      if (left && right && right.x - left.x > 0.3) sleeves = { left, right };
      if (p.neck) collar = layer.top - (p.neck.y + 0.5) * s;
    }

    let hat = false;
    if (pieces.head) {
      const p = pieces.head;
      hat = p.h / p.w < 0.72;
      let s;
      let top;
      if (hat) {
        // Wide, short pieces (hats, circlets) sit on a head rather than replacing it.
        s = Math.min(0.42 / p.w, 0.2 / p.h);
        top = 1.66 + p.h * s * 0.55;
      } else {
        s = Math.min(cfg.head / p.h, cfg.headMaxWidth / p.w);
        // Tuck the helm into the collar; fall back to a fixed height without a chest.
        const bottom = collar !== null ? collar - p.h * s * 0.16 : cfg.headTop - p.h * s;
        top = clamp(bottom + p.h * s, 1.58, 1.86);
      }
      add("head", p, (-p.w * s) / 2, top, s);
    }

    if (pieces.hands) {
      const p = pieces.hands;
      const s = cfg.hands / p.h;
      for (const side of [-1, 1]) {
        // Fingers should point away from the body.
        const mirror = side < 0 ? p.fingerDir > 0 : p.fingerDir < 0;
        const cuffX = (mirror ? p.w - p.cuff.x : p.cuff.x) * s;
        const tip = sleeves ? (side < 0 ? sleeves.left : sleeves.right) : { x: side * 0.27, y: 1.0 };
        const anchorX = tip.x - side * 0.025;
        add("hands", p, anchorX - cuffX, tip.y + p.cuff.y * s + 0.015, s, mirror);
      }
    }

    // Paint order: held items, legs, chest, head, hands.
    const order = { main: 0, off: 0, legs: 1, chest: 2, head: 3, hands: 4 };
    layers.sort((a, b) => order[a.slot] - order[b.slot]);
    return { gameKey, layers, sleeves, collar, hat, outfit, cfg };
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
      mannequin: light ? "rgba(60, 48, 36, 0.09)" : "rgba(236, 228, 216, 0.07)",
      mannequinEdge: light ? "rgba(60, 48, 36, 0.16)" : "rgba(236, 228, 216, 0.12)",
      shadow: light ? "rgba(40, 30, 20, 0.28)" : "rgba(0, 0, 0, 0.6)",
      contact: light ? "rgba(40, 30, 20, 0.22)" : "rgba(0, 0, 0, 0.55)",
      glow: light ? [255, 255, 255, 0.7] : [236, 228, 216, 0.05],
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
      shape(() => ctx.ellipse(0, neck + 0.12, 0.082, 0.108, 0, 0, Math.PI * 2));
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
    if (!has("hands")) {
      const tips = scene.sleeves || { left: { x: -0.27, y: 0.98 }, right: { x: 0.27, y: 0.98 } };
      shape(() => {
        ctx.ellipse(tips.left.x + 0.01, tips.left.y - 0.06, 0.035, 0.06, 0.1, 0, Math.PI * 2);
        ctx.moveTo(tips.right.x - 0.01 + 0.035, tips.right.y - 0.06);
        ctx.ellipse(tips.right.x - 0.01, tips.right.y - 0.06, 0.035, 0.06, -0.1, 0, Math.PI * 2);
      });
    }
    if (!has("legs")) {
      shape(() => {
        roundedLimb(ctx, -0.085, 0.86, -0.075, 0.07, 0.07, 0.04);
        roundedLimb(ctx, 0.085, 0.86, 0.075, 0.07, 0.07, 0.04);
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

    if (options.background !== false) {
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
    const tips = scene.sleeves || { left: { x: -0.27, y: 0.98 }, right: { x: 0.27, y: 0.98 } };
    const nearHand = [tips.left, tips.right].some((tip) => Math.hypot(mx - tip.x, my - (tip.y - 0.06)) < 0.09);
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
    document.addEventListener("tincture:theme", draw);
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

  T.Figure = { prepare, compose, paint, hitTest, mount, themeColours, contentFrame, FRAME, tuning };
})();
