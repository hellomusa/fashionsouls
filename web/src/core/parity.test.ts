/**
 * Parity with the vanilla site: loads assets/js/core.js into jsdom and checks
 * the TypeScript port gives the same answers on every real item. Delete this
 * file once the old site is retired.
 */
import { readFileSync } from "node:fs";
import { REPO_ROOT, catalog, gameKeys, seeded } from "../test/fixtures";
import { hexToLab, itemDistance } from "./colour";
import { armourSets } from "./sets";
import { suggestName } from "./names";
import { readSharedLook, shareQuery } from "./share";
import * as Stylist from "./stylist";
import { SLOTS, type GameKey } from "./games";
import type { Item } from "./catalog";
import type { Outfit } from "./outfit";

type Legacy = any;

const legacy: Legacy = (() => {
  new Function(readFileSync(`${REPO_ROOT}assets/js/core.js`, "utf8"))();
  return (window as unknown as { FashionSouls: Legacy }).FashionSouls;
})();

function randomOutfit(items: readonly Item[], random: () => number, fill = 0.6): Outfit {
  const outfit: Outfit = {};
  for (const slot of SLOTS) {
    if (random() > fill) continue;
    const pool = items.filter((item) => slot.accepts.includes(item.type));
    const item = pool[Math.floor(random() * pool.length)];
    if (item) outfit[slot.id] = { name: item.name, image: item.image, type: item.type };
  }
  return outfit;
}

/** Run fn with Math.random replaced by a seeded generator. */
function withSeed<T>(seed: number, fn: () => T): T {
  const original = Math.random;
  Math.random = seeded(seed);
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

describe.each(gameKeys)("parity with core.js: %s", (gameKey: GameKey) => {
  const { items, byKey } = catalog(gameKey);
  const random = seeded(gameKey.length * 7919);
  const outfits = Array.from({ length: 40 }, () => randomOutfit(items, random));

  it("converts every colour to the same LAB values", () => {
    for (const item of items) {
      for (const hex of [item.primaryColor, ...item.secondaryColors]) {
        expect(hexToLab(hex)).toEqual(legacy.hexToLab(hex));
      }
    }
  });

  it("scores every item the same against sample colours", () => {
    for (const target of ["#8b1a1a", "#d4af37", "#2f4f4f", "#f0ead6"]) {
      const lab = hexToLab(target);
      for (const weight of [0, 0.35, 1]) {
        for (const item of items) {
          expect(itemDistance(lab, item, weight)).toBeCloseTo(legacy.itemDistance(lab, item, weight), 10);
        }
      }
    }
  });

  it("finds the same armour sets", () => {
    const summary = (sets: { name: string; list: { name: string }[] }[]) =>
      sets.map((set) => `${set.name}: ${set.list.map((item) => item.name).join(", ")}`);
    expect(summary(armourSets(items))).toEqual(summary(legacy.armourSets(items)));
  });

  it("suggests the same names", () => {
    for (const outfit of outfits) {
      expect(suggestName(outfit, byKey, gameKey)).toBe(legacy.suggestName(outfit, byKey, gameKey));
    }
  });

  it("completes looks the same way", () => {
    for (const outfit of outfits.slice(0, 10)) {
      expect(Stylist.complete(items, outfit, byKey)).toEqual(legacy.Stylist.complete(items, outfit, byKey));
    }
  });

  it("shuffles the same way given the same random numbers", () => {
    outfits.slice(0, 10).forEach((outfit, i) => {
      const locked = (slotId: string) => slotId === "chest" || slotId === "main";
      const ours = Stylist.shuffle(items, outfit, byKey, locked, seeded(i));
      const theirs = withSeed(i, () => legacy.Stylist.shuffle(items, outfit, byKey, locked));
      expect(ours).toEqual(theirs);
    });
  });

  it("reads share links the same way", () => {
    for (const outfit of outfits.slice(0, 10)) {
      const query = `?${shareQuery(outfit, "Test Look")}`;
      window.history.replaceState(null, "", `/${gameKey}.html${query}`);
      expect(readSharedLook(items, query)).toEqual(legacy.readSharedLook(items));
    }
  });
});
