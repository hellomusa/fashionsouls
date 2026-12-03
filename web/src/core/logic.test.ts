import { catalog, seeded } from "../test/fixtures";
import * as Stylist from "./stylist";
import { armourSets, setKey } from "./sets";
import { readSharedLook, shareQuery } from "./share";
import { hashString, suggestName } from "./names";
import { matchPercent, searchItems } from "./search";
import { equipRoll } from "./stats";
import { wikiUrl, wikiName, iconUrl } from "./catalog";

const ds3 = catalog("ds3");

describe("setKey", () => {
  it.each([
    ["Alva Helm", "alva"],
    ["Helm of Favor", "of favor"],
    ["Armor of the Pale Shade", "of pale shade"],
    ["Alva Armor (Altered)", "alva"],
    ["Zweihander", null],
  ])("%s → %s", (name, key) => {
    expect(setKey(name)?.key ?? null).toBe(key);
  });
});

describe("armourSets", () => {
  it("finds sets of at least three pieces in head, chest, hands, legs order", () => {
    const sets = armourSets(ds3.items);
    expect(sets.length).toBeGreaterThan(20);
    for (const set of sets) {
      expect(set.list.length).toBeGreaterThanOrEqual(3);
      const order = set.list.map((item) => ["head", "chest", "hands", "legs"].indexOf(item.type));
      expect(order).toEqual([...order].sort());
    }
  });
});

describe("Stylist", () => {
  const anyChest = ds3.items.find((item) => item.type === "chest")!;

  it("complete fills every empty slot and keeps worn pieces", () => {
    const worn = { chest: { name: anyChest.name, image: anyChest.image, type: anyChest.type } };
    const next = Stylist.complete(ds3.items, worn, ds3.byKey)!;
    expect(Object.keys(next).sort()).toEqual(["chest", "hands", "head", "legs", "main", "off"]);
    expect(next.chest).toEqual(worn.chest);
  });

  it("complete returns null for an empty outfit", () => {
    expect(Stylist.complete(ds3.items, {}, ds3.byKey)).toBeNull();
  });

  it("shuffle is deterministic for a given random source and never repeats a piece", () => {
    const a = Stylist.shuffle(ds3.items, {}, ds3.byKey, undefined, seeded(1));
    const b = Stylist.shuffle(ds3.items, {}, ds3.byKey, undefined, seeded(1));
    expect(a).toEqual(b);
    const names = Object.values(a).map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("alternatives returns pieces of the slot's natural type", () => {
    const alts = Stylist.alternatives(ds3.items, {}, ds3.byKey, "off", 5);
    expect(alts).toHaveLength(5);
    expect(alts.every((item) => item.type === "shields")).toBe(true);
  });
});

describe("share links", () => {
  it("round-trips an outfit and name", () => {
    const outfit = Stylist.shuffle(ds3.items, {}, ds3.byKey, undefined, seeded(3));
    const look = readSharedLook(ds3.items, shareQuery(outfit, "Night Watch"));
    expect(look).toEqual({ outfit, name: "Night Watch", missing: 0 });
  });

  it("matches names case-insensitively and counts unknown pieces", () => {
    const helm = ds3.items.find((item) => item.type === "head")!;
    const look = readSharedLook(ds3.items, `head=${encodeURIComponent(helm.name.toUpperCase())}&legs=Nope`);
    expect(look?.outfit.head?.name).toBe(helm.name);
    expect(look?.missing).toBe(1);
  });

  it("returns null when the query holds no slots", () => {
    expect(readSharedLook(ds3.items, "?name=Only+A+Name")).toBeNull();
  });
});

describe("names", () => {
  it("hashString is FNV-1a", () => {
    expect(hashString("")).toBe(2166136261);
    expect(hashString("a")).toBe(0xe40c292c);
  });

  it("suggestName is stable and empty for an empty outfit", () => {
    const outfit = Stylist.shuffle(ds3.items, {}, ds3.byKey, undefined, seeded(9));
    expect(suggestName(outfit, ds3.byKey, "ds3")).toMatch(/^The \w[\w ]* [\w ]+$/);
    expect(suggestName(outfit, ds3.byKey, "ds3")).toBe(suggestName(outfit, ds3.byKey, "ds3"));
    expect(suggestName({}, ds3.byKey, "ds3")).toBe("");
  });
});

describe("searchItems", () => {
  const base = { text: "", types: new Set<never>(), colour: null, secondaryWeight: 0.5, tolerance: 12 };

  it("filters by name and type", () => {
    const hits = searchItems(ds3.items, { ...base, text: "knight", types: new Set(["head"] as const) });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every(({ item }) => item.type === "head" && /knight/i.test(item.name))).toBe(true);
  });

  it("ranks by colour within tolerance, closest first", () => {
    const hits = searchItems(ds3.items, { ...base, colour: "#7a1f1f" });
    const distances = hits.map((hit) => hit.distance!);
    expect(distances.every((d) => d <= 12)).toBe(true);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it("matchPercent maps distance to a friendly score", () => {
    expect(matchPercent(0)).toBe(100);
    expect(matchPercent(15)).toBe(50);
    expect(matchPercent(60)).toBe(1);
  });
});

describe("stats", () => {
  it.each([
    [10, 100, "Light"],
    [50, 100, "Medium"],
    [100, 100, "Heavy"],
    [101, 100, "Overloaded"],
  ])("equipRoll(%d, %d) is %s", (weight, max, name) => {
    expect(equipRoll(weight, max)?.name).toBe(name);
  });

  it("equipRoll needs a positive max load", () => {
    expect(equipRoll(10, 0)).toBeNull();
  });
});

describe("links", () => {
  it("builds wiki URLs for games without links in the data", () => {
    expect(wikiUrl("ds1", "Knight's Armor (Altered)")).toBe("https://darksouls.wiki.fextralife.com/Knight%27s+Armor");
    expect(wikiUrl("ds3", "Anything")).toBeNull();
  });

  it("names the wiki", () => {
    expect(wikiName("https://x.wiki.fextralife.com/a")).toBe("Fextralife");
    expect(wikiName("https://bloodborne.fandom.com/a")).toBe("Fandom");
    expect(wikiName(null)).toBe("");
  });

  it("encodes icon paths segment by segment", () => {
    expect(iconUrl("eldenring", { image: "Weapons/Rosus' Axe.webp" }, { hd: true })).toMatch(
      /pages\/eldenring\/hd\/Weapons\/Rosus'%20Axe\.webp$/,
    );
  });
});
