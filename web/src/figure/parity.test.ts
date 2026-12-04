/**
 * Parity with the vanilla figure (assets/js/figure.js). Both run on the same
 * real icons, decoded with sharp: the pixel clean-up and measurements must
 * match exactly, and so must the layout of every layer for random outfits.
 * Canvas steps (rotation, mirroring) are covered by the browser parity check
 * in scripts/figure-parity.mjs. Delete this file once the old site is retired.
 *
 * Intentional differences from the old code, left out of the comparison:
 * - Shoes and boots (legs pieces that start as two shapes) stand on the floor;
 *   the old code hung them from the waist like a skirt.
 * - Long cloths that reach the floor without feet show the legs behind them.
 */
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { REPO_ROOT, catalog, gameKeys, seeded } from "../test/fixtures";
import { SLOTS, type GameKey, type ItemRef, type Outfit } from "../core";
import { alphaBounds, cleanPixels, emptyBand, measure } from "./pixels";
import { compose } from "./compose";
import { sizePiece, tuning } from "./tuning";
import type { Piece, Scene } from "./types";
import type { PrepareFn } from "./prepare";

// The old code is untyped.
type Legacy = any;

declare global {
  var __testPrepare: PrepareFn | undefined;
}

const legacy: Legacy = (() => {
  const w = window as unknown as { FashionSouls?: Legacy };
  if (!w.FashionSouls) new Function(readFileSync(`${REPO_ROOT}assets/js/core.js`, "utf8"))();
  let source = readFileSync(`${REPO_ROOT}assets/js/figure.js`, "utf8");
  // Expose the pure helpers, and route prepare through the shared test loader.
  source = source.replace("function prepare(gameKey, entry,", "function prepareInBrowser(gameKey, entry,");
  source = source.replace('"use strict";', '"use strict";\n  const prepare = (...args) => globalThis.__testPrepare(...args);');
  source = source.replace(
    "T.Figure = {",
    "T.Figure = { stripShadow, dropFragments, alphaBounds, principalAxis, measure, emptyBand, armsFrom, headKindByName,",
  );
  new Function(source)();
  return w.FashionSouls!.Figure;
})();

/** Decode an HD icon (falling back to the 200 px one) to RGBA. */
async function decode(gameKey: GameKey, image: string) {
  for (const folder of ["hd", "icons"]) {
    try {
      const { data, info } = await sharp(`${REPO_ROOT}pages/${gameKey}/${folder}/${image}`)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { px: new Uint8ClampedArray(data), W: info.width, H: info.height };
    } catch {
      /* try the next folder */
    }
  }
  throw new Error(`No icon for ${image}`);
}

/**
 * A Node stand-in for prepare: real pixels and measurements, no canvas, no
 * rotation. Shared by both implementations, so layout gets identical input.
 */
const pieceCache = new Map<string, Promise<Piece>>();
const nodePrepare: PrepareFn = (gameKey, entry) => {
  const key = `${gameKey}|${entry.image}`;
  let piece = pieceCache.get(key);
  if (!piece) {
    piece = decode(gameKey, entry.image).then(({ px, W, H }) => {
      const { axis } = cleanPixels(px, W, H);
      const box = alphaBounds(px, W, H)!;
      const alpha = new Uint8ClampedArray(box.w * box.h);
      let area = 0;
      for (let y = 0; y < box.h; y++) {
        for (let x = 0; x < box.w; x++) {
          const a = px[((y + box.y) * W + (x + box.x)) * 4 + 3]!;
          alpha[y * box.w + x] = a;
          if (a > 128) area++;
        }
      }
      return {
        canvas: null as unknown as HTMLCanvasElement,
        alpha,
        w: box.w,
        h: box.h,
        elongation: axis.elongation,
        downAngle: Math.PI / 2,
        area,
        fill: area / (box.w * box.h),
        cropped: {},
        name: entry.name,
        ...measure(alpha, box.w, box.h),
      };
    });
    pieceCache.set(key, piece);
  }
  return piece;
};
globalThis.__testPrepare = nodePrepare;

const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

/** The comparable part of a scene: numbers and flags, not canvases. */
function summary(scene: Scene) {
  return plain({
    layers: scene.layers.map(({ slot, name, x, top, s, mirror, w, h }) => ({ slot, name, x, top, s, mirror, w, h })),
    sleeves: scene.sleeves,
    arms: scene.arms,
    collar: scene.collar,
    hat: scene.hat,
    bareHands: scene.bareHands,
    shortLegs: scene.shortLegs,
    bareLegs: scene.bareLegs,
    legsX: scene.legsX,
    headX: scene.headX,
  });
}

function randomOutfit(items: ReturnType<typeof catalog>["items"], random: () => number): Outfit {
  const outfit: Outfit = {};
  for (const slot of SLOTS) {
    if (random() > 0.75) continue;
    const pool = items.filter((item) => slot.accepts.includes(item.type));
    const item = pool[Math.floor(random() * pool.length)];
    if (item) outfit[slot.id] = { name: item.name, image: item.image, type: item.type } satisfies ItemRef;
  }
  return outfit;
}

describe.each(gameKeys)("figure parity with figure.js: %s", (gameKey) => {
  const { items } = catalog(gameKey);
  const random = seeded(gameKey.length * 104729);
  const sample = Array.from({ length: 12 }, () => items[Math.floor(random() * items.length)]!);

  it("cleans and measures icons identically", async () => {
    for (const item of sample) {
      const a = await decode(gameKey, item.image);
      const b = { ...a, px: new Uint8ClampedArray(a.px) };
      const ours = cleanPixels(a.px, a.W, a.H);
      legacy.stripShadow(b.px);
      legacy.dropFragments(b.px, b.W, b.H);
      expect(a.px).toEqual(b.px);
      expect(ours.raw).toEqual(legacy.alphaBounds(b.px, b.W, b.H, 60));
      expect(ours.axis).toEqual(legacy.principalAxis(b.px, b.W, b.H));

      const piece = await nodePrepare(gameKey, item);
      expect(plain(measure(piece.alpha, piece.w, piece.h))).toEqual(plain(legacy.measure(piece.alpha, piece.w, piece.h)));
      expect(emptyBand(piece)).toBe(legacy.emptyBand(piece));
    }
  });

  it("sizes pieces identically", async () => {
    const cfg = tuning(gameKey);
    const { footwearWidth: _w, footwearMaxHeight: _h, ...shared } = cfg;
    expect(plain(shared)).toEqual(plain(legacy.tuning(gameKey)));
    // Chest and legs are sized in compose(); sizePiece covers heads, hands and held items.
    for (const item of sample.filter((i) => i.type !== "chest" && i.type !== "legs")) {
      const piece = await nodePrepare(gameKey, item);
      const slot = SLOTS.find((s) => s.accepts[0] === item.type)!.id;
      expect(sizePiece(slot, piece, item.type, cfg)).toEqual(legacy.sizePiece(slot, piece, item.type, cfg));
    }
  });

  it("lays out random outfits identically", async () => {
    for (let i = 0; i < 15; i++) {
      const outfit = randomOutfit(items, random);
      const ours = await compose(gameKey, outfit, nodePrepare);
      if (ours.footwear) continue;
      const theirs = await legacy.compose(gameKey, outfit);
      // Allowed: bare legs behind a floor-length cloth.
      if (ours.bareLegs && !theirs.bareLegs) {
        theirs.bareLegs = true;
        theirs.legsX = ours.legsX;
      }
      expect(summary(ours)).toEqual(summary(theirs));
    }
  }, 30_000);
});

describe("footwear", () => {
  it("stands shoes and boots on the floor instead of hanging them from the waist", async () => {
    for (const [gameKey, name] of [
      ["eldenring", "Old Aristocrat Shoes"],
      ["bloodborne", "Arianna's Shoes"],
      ["eldenring", "Champion Gaiters"],
    ] as const) {
      const item = catalog(gameKey).items.find((i) => i.name === name)!;
      const scene = await compose(gameKey, { legs: item }, nodePrepare);
      const legs = scene.layers.find((layer) => layer.slot === "legs")!;
      expect(scene.footwear, name).toBe(true);
      expect(scene.bareLegs, name).toBe(true);
      expect(legs.top - legs.h, name).toBeCloseTo(0); // on the floor
      expect(legs.top, name).toBeLessThanOrEqual(0.55); // no higher than the knee
    }
  });

  it("shows the legs behind a long cloth that reaches the floor without feet", async () => {
    for (const [gameKey, name] of [
      ["ds2", "Prisoner's Waistcloth"],
      ["ds3", "Loincloth"],
    ] as const) {
      const item = catalog(gameKey).items.find((i) => i.name === name)!;
      expect((await compose(gameKey, { legs: item }, nodePrepare)).bareLegs, name).toBe(true);
    }
    // Ordinary trousers still cover them.
    const trousers = catalog("ds3").items.find((i) => i.name === "Assassin Trousers")!;
    expect((await compose("ds3", { legs: trousers }, nodePrepare)).bareLegs).toBe(false);
  });

  it("still hangs skirts, loincloths and smalls from the waist", async () => {
    for (const [gameKey, name] of [
      ["eldenring", "Deathbed Smalls"],
      ["eldenring", "Ascetic's Loincloth"],
      ["bloodborne", "Doll Skirt"],
      ["ds1", "Crimson Waistcloth"],
      ["ds3", "Fire Witch Leggings"],
    ] as const) {
      const item = catalog(gameKey).items.find((i) => i.name === name)!;
      const scene = await compose(gameKey, { legs: item }, nodePrepare);
      expect(scene.footwear, name).toBe(false);
      expect(scene.shortLegs, name).toBe(true);
    }
  });
});
