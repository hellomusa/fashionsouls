/**
 * Layout: turn an outfit into a scene of positioned layers, in metres
 * (x right, y up, origin on the floor at the figure's centre). Missing or
 * broken pieces are skipped. `prep` is injectable so layout can be tested
 * without a browser.
 */
import type { GameKey, SlotId } from "../core";
import type { Outfit } from "../core";
import { prepare as defaultPrepare, type PrepareFn } from "./prepare";
import { emptyBand, footSpan, topShapes } from "./pixels";
import { ARM, HAND_BAND, HEAD_ALIGN, WAIST_ALIGN, clamp, headKindByName, sizePiece, tuning, type Tuning } from "./tuning";
import type { Arm, Layer, Piece, Scene, Tip } from "./types";

/** Paint order: held items, legs, chest, head, hands. */
const PAINT_ORDER: Record<SlotId, number> = { main: 0, off: 0, legs: 1, chest: 2, head: 3, hands: 4 };

/** Follow each arm from the shoulder through its sleeve end. */
export function armsFrom(sleeves: { left: Tip; right: Tip }, cfg: Tuning): { left: Arm; right: Arm } {
  const side = (tip: Tip, sign: number): Arm => {
    const shoulder = { x: sign * ARM.shoulderX, y: cfg.shoulder - ARM.shoulderDrop };
    const dx = (tip.x - shoulder.x) * sign;
    const dy = shoulder.y - tip.y;
    const reach = Math.hypot(dx, dy);
    // Forearm and hand follow the game's pose: the angle its icons draw arms at.
    const rad = (cfg.handAngle * Math.PI) / 180;
    const ux = sign * Math.sin(rad);
    const uy = -Math.cos(rad);
    const radius = clamp((tip.thick || 0.08) * 0.32, 0.026, 0.042);
    return { from: { x: tip.x, y: tip.y }, to: null, ux, uy, reach, radius };
  };
  return { left: side(sleeves.left, -1), right: side(sleeves.right, 1) };
}

export async function compose(gameKey: GameKey, outfit: Outfit, prep: PrepareFn = defaultPrepare): Promise<Scene> {
  const cfg = tuning(gameKey);

  const jobs: Partial<Record<SlotId, Promise<Piece>>> = {};
  for (const slot of ["head", "chest", "hands", "legs"] as const) {
    const entry = outfit[slot];
    if (entry) jobs[slot] = prep(gameKey, entry, { swapHand: slot === "hands" && !!cfg.leftHandIcons });
  }
  for (const slot of ["main", "off"] as const) {
    const entry = outfit[slot];
    if (entry) jobs[slot] = prep(gameKey, entry, { upright: entry.type !== "shields" });
  }
  const pieces: Partial<Record<SlotId, Piece>> = {};
  await Promise.all(
    (Object.entries(jobs) as [SlotId, Promise<Piece>][]).map(([slot, job]) =>
      job.then(
        (piece) => (pieces[slot] = piece),
        (error: unknown) => console.warn(error),
      ),
    ),
  );

  const layers: Layer[] = [];
  const add = (slot: SlotId, piece: Piece, x: number, top: number, s: number, mirror = false): Layer => {
    const layer: Layer = { slot, name: outfit[slot]!.name, piece, x, top, s, mirror, w: piece.w * s, h: piece.h * s };
    layers.push(layer);
    return layer;
  };

  // Held items stand on the floor either side of the figure.
  for (const [slot, side] of [["main", -1], ["off", 1]] as const) {
    const piece = pieces[slot];
    if (!piece) continue;
    const { s } = sizePiece(slot, piece, outfit[slot]!.type, cfg);
    add(slot, piece, side * 0.6 - (piece.w * s) / 2, piece.h * s, s);
  }

  let shortLegs = false;
  let footwear = false;
  if (pieces.legs) {
    const p = pieces.legs;
    // Icons cut off by the frame are wide for their height; don't shrink them.
    const s =
      p.cropped.top || p.cropped.left || p.cropped.right ? cfg.legs / p.h : Math.min(cfg.legs / p.h, cfg.legsMaxWidth / p.w);
    if (p.h * s < 0.72 && topShapes(p) === 2) {
      // Shoes and boots: two separate shapes from the top down. They stand on
      // the floor, a pair's width across, no taller than the knee.
      const fs = Math.min(cfg.footwearWidth / p.w, cfg.footwearMaxHeight / p.h);
      add("legs", p, (-p.w * fs) / 2, p.h * fs, fs);
      footwear = true;
    } else if (p.h * s < 0.72) {
      // Skirts, waistcloths and loincloths: hang from the waist, legs showing below.
      add("legs", p, (-p.w * s) / 2, cfg.legs + 0.02, s);
      shortLegs = true;
    } else {
      add("legs", p, (-p.w * s) / 2, p.h * s, s);
    }
  }

  let sleeves: Scene["sleeves"] = null;
  let collar: number | null = null;
  if (pieces.chest) {
    const p = pieces.chest;
    // Height sets the scale, within sensible shoulder widths, so a long robe
    // (narrow icon) grows downwards rather than shrinking.
    const s = clamp(cfg.chest / p.h, cfg.chestMinWidth / p.w, cfg.chestMaxWidth / p.w);
    // Centre the chest on its body axis, not its bounding box.
    const align = cfg.alignBody ? WAIST_ALIGN : 0;
    const layer = add("chest", p, -clamp(p.axisX * s, p.w * s * 0.5 - align, p.w * s * 0.5 + align), cfg.shoulder, s);
    const toWorld = (pt: Tip | null): Tip | null =>
      pt && { x: layer.x + (pt.x + 0.5) * s, y: layer.top - (pt.y + 0.5) * s, thick: (pt.thick || 0) * s };
    const left = toWorld(p.tips.left);
    const right = toWorld(p.tips.right);
    if (left && right && right.x - left.x > 0.3) sleeves = { left, right };
    if (p.neck) collar = layer.top - (p.neck.y + 0.5) * s;

    // Close any gap at the waist: if the legs stop short of the chest's hem,
    // grow them (from the floor up) until they tuck under it, within limits.
    const legs = layers.find((entry) => entry.slot === "legs");
    const hem = layer.top - layer.h;
    if (legs && !shortLegs && !footwear && legs.top < hem + 0.05) {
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
    // Line the legs' axis up under the chest's.
    if (legs && !shortLegs && !footwear && cfg.alignBody) {
      const torso = layer.x + p.axisX * s;
      const waist = legs.x + legs.piece.legsAxisX * legs.s;
      legs.x += clamp(torso - waist, -WAIST_ALIGN, WAIST_ALIGN);
    }
  }

  // The head sits over the collar, kept near the body's centre line.
  let hat = false;
  let headX = 0;
  const chestLayer = layers.find((entry) => entry.slot === "chest");
  if (chestLayer) {
    const cp = chestLayer.piece;
    const axis = chestLayer.x + cp.axisX * chestLayer.s;
    headX = clamp(chestLayer.x + cp.neckX * chestLayer.s, axis - HEAD_ALIGN, axis + HEAD_ALIGN);
  }
  if (pieces.head) {
    const p = pieces.head;
    // Hats and sparse pieces (crowns, circlets, masks) are worn over a head, so
    // the mannequin's head stays visible.
    const sized = sizePiece("head", p, "head", cfg);
    let s = sized.s;
    hat = sized.kind === "worn";
    // A helm can't outweigh the body: at most half the chest piece's mass.
    if (!hat && chestLayer) {
      const chestMass = Math.sqrt(chestLayer.piece.area) * chestLayer.s;
      s = Math.min(s, (0.5 * chestMass) / Math.sqrt(Math.max(1, p.area)));
    }
    const wide = p.h / p.w < 0.72 || p.h * s < 0.2;
    let top: number;
    if (hat) {
      const h = p.h * s;
      const named = headKindByName(p.name);
      if (named === "face") top = 1.53 + h; // masks and blindfolds cover the face
      else if (wide) top = 1.66 + h * 0.55; // brim sits at the brow
      else if (p.h / p.w > 1.5 && named !== "top") top = 1.53 + h; // tall masks cover the face
      // Crowns and tall hats sit on top. A brim well above the bottom means straps
      // hang below it; a brim in the upper half is antlers or horns, not a brim.
      else top = 1.64 + h * (p.brim > 0.5 ? Math.min(1, p.brim + 0.04) : 1);
    } else {
      // Tuck the helm into the collar, within where a neck can be. Without a
      // chest, sit on the mannequin's neck so short wide helms don't float.
      const neckLine = collar !== null ? clamp(collar, 1.4, 1.56) : cfg.headTop - 0.25;
      // Straps below a helm don't count; horns on a wide helm and ties on a mask do.
      const strap = wide || headKindByName(p.name) === "face" ? 0 : p.hang || 0;
      const bottom = neckLine - p.h * s * (0.16 + strap);
      top = clamp(bottom + p.h * s, 1.6, 1.98);
    }
    // Centre the face (not crest, plume or drape) over the collar; hats on their brim.
    add("head", p, headX - (hat ? p.w / 2 : p.faceX) * s, top, s);
  }

  // Arms: follow each from the shoulder through its sleeve end, so hands land
  // at arm's length instead of wherever the sleeve stops.
  const arms = sleeves && armsFrom(sleeves, cfg);

  if (pieces.hands && outfit.hands) {
    const p = pieces.hands;
    const base = sizePiece("hands", p, "hands", cfg).s;
    let s = base;
    // Not lost in the sleeve: the cuff should fill ~70% of the sleeve at the
    // wrist, but a hand comes out of a wide sleeve, so the boost is capped.
    if (sleeves && p.cuffWidth > 0) {
      const sleeve = Math.max(sleeves.left.thick ?? 0, sleeves.right.thick ?? 0);
      if (sleeve > 0) s = Math.min(Math.max(s, (sleeve * 0.7) / p.cuffWidth), base * 1.35);
    }
    const handMass = Math.sqrt(Math.max(1, p.area));
    s = clamp(s, HAND_BAND.minMass / handMass, Math.min(HAND_BAND.maxMass / handMass, HAND_BAND.maxH / p.h));
    // Turn each glove to run along its arm. Gloves are prepared pointing down
    // and out to the left and mirrored for the right; rotation keeps pixel
    // size, so turning never changes a glove's size.
    const swapHand = Boolean(cfg.leftHandIcons);
    const rad = (cfg.handAngle * Math.PI) / 180;
    const handEntry = outfit.hands;
    const turned = await Promise.all(
      [-1, 1].map(() => {
        const target = Math.atan2(Math.cos(rad), -Math.sin(rad));
        // The glove's own direction, cuff to fingertips.
        const own = p.fingertips ? Math.atan2(p.fingertips.y - p.cuff.y, p.fingertips.x - p.cuff.x) : p.downAngle;
        let turn = target - own;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        return prep(gameKey, handEntry, { swapHand, turn }).catch(() => p);
      }),
    );
    for (const side of [-1, 1]) {
      const g = turned[side < 0 ? 0 : 1]!;
      const mirror = side > 0; // fingers point away from the body
      const cuffX = (mirror ? g.w - g.cuff.x : g.cuff.x) * s;
      let tip: Tip = sleeves ? (side < 0 ? sleeves.left : sleeves.right) : { x: side * 0.27, y: 1.0 };
      if (arms) {
        // Fingertips at arm's length: a short glove moves down the arm, an
        // elbow-length gauntlet already reaches and stays at the sleeve.
        const arm = side < 0 ? arms.left : arms.right;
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

  layers.sort((a, b) => PAINT_ORDER[a.slot] - PAINT_ORDER[b.slot]);
  // Sparse hand pieces (bracelets, wraps) leave the hand showing.
  const bareHands = Boolean(pieces.hands && pieces.hands.fill < 0.3);
  // Shorts and shoes with bare legs between: the mannequin's legs show through.
  // Also a long cloth that hangs to the floor without feet (a strip under 10 cm wide).
  const legsLayer = layers.find((entry) => entry.slot === "legs");
  const bareLegs = Boolean(
    pieces.legs &&
      legsLayer &&
      !shortLegs &&
      (footwear || emptyBand(pieces.legs) > 0.12 || footSpan(pieces.legs) * legsLayer.w < 0.1),
  );
  const legsX = bareLegs && legsLayer ? legsLayer.x + legsLayer.piece.legsAxisX * legsLayer.s : 0;
  return { gameKey, layers, sleeves, arms, collar, hat, bareHands, shortLegs, footwear, bareLegs, legsX, headX, outfit, cfg };
}
