import { createOutfitStore, sanitizeOutfit } from "./outfit";
import { createOwnedStore } from "./owned";
import { createPresetStore } from "./presets";
import { memoryStore } from "../test/fixtures";
import type { ItemRef } from "./catalog";

const helm: ItemRef = { name: "Alva Helm", image: "Head/Alva Helm.webp", type: "head" };
const sword: ItemRef = { name: "Longsword", image: "Weapons/Longsword.webp", type: "weapons" };
const dagger: ItemRef = { name: "Dagger", image: "Weapons/Dagger.webp", type: "weapons" };
const shield: ItemRef = { name: "Grass Crest Shield", image: "Shields/Grass Crest Shield.webp", type: "shields" };

describe("sanitizeOutfit", () => {
  it("keeps valid entries in known slots and drops the rest", () => {
    expect(
      sanitizeOutfit({ head: helm, cape: helm, chest: { name: 3 }, legs: null, main: { ...sword, extra: true } }),
    ).toEqual({ head: helm, main: sword });
  });

  it.each([null, undefined, "x", 42])("returns an empty outfit for %j", (value) => {
    expect(sanitizeOutfit(value)).toEqual({});
  });
});

describe("outfit store", () => {
  it("puts weapons in the main hand, then the off hand", () => {
    const store = createOutfitStore("ds3", memoryStore());
    expect(store.equip(sword)).toBe("main");
    expect(store.equip(dagger)).toBe("off");
    expect(store.equip(shield)).toBe("off"); // shield's natural slot is the off hand
  });

  it("persists, undoes and notifies", () => {
    const kv = memoryStore();
    const store = createOutfitStore("ds3", kv);
    const listener = vi.fn();
    store.subscribe(listener);

    store.equip(helm);
    expect(store.getSnapshot().outfit).toEqual({ head: helm });
    expect(kv.get("ds3:outfit", {})).toEqual({ head: helm });
    expect(store.getSnapshot().canUndo).toBe(true);

    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().outfit).toEqual({});
    expect(store.undo()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("ignores no-op changes and returns a stable snapshot between them", () => {
    const store = createOutfitStore("ds3", memoryStore());
    store.equip(helm);
    const before = store.getSnapshot();
    store.equip(helm);
    store.remove("legs");
    expect(store.getSnapshot()).toBe(before);
  });

  it("restores outfit and locks from storage, dropping junk", () => {
    const kv = memoryStore({ "ds3:outfit": { head: helm, bogus: 1 }, "ds3:locks": ["head", "nope"] });
    const store = createOutfitStore("ds3", kv);
    expect(store.getSnapshot().outfit).toEqual({ head: helm });
    expect([...store.getSnapshot().locks]).toEqual(["head"]);
  });

  it("toggles locks", () => {
    const store = createOutfitStore("ds3", memoryStore());
    expect(store.toggleLock("head")).toBe(true);
    expect(store.toggleLock("head")).toBe(false);
  });

  it("caps outfit names at 60 characters", () => {
    const store = createOutfitStore("ds3", memoryStore());
    store.setName("x".repeat(100));
    expect(store.getName()).toHaveLength(60);
  });
});

describe("owned store", () => {
  it("toggles and persists by name and image", () => {
    const kv = memoryStore();
    const owned = createOwnedStore("eldenring", kv);
    expect(owned.toggle(helm)).toBe(true);
    expect(owned.has(helm)).toBe(true);
    expect(kv.get("eldenring:owned", [])).toEqual(["Alva Helm|Head/Alva Helm.webp"]);
    expect(owned.toggle(helm)).toBe(false);
  });
});

describe("preset store", () => {
  it("adds newest first, updates and removes", () => {
    const presets = createPresetStore("ds1", memoryStore());
    const first = presets.add("", { head: helm });
    const second = presets.add("Knight", { main: sword });
    expect(first.name).toBe("Outfit 1");
    expect(presets.getSnapshot().map((p) => p.id)).toEqual([second.id, first.id]);

    presets.update(first.id, { name: "Renamed" });
    expect(presets.getSnapshot().find((p) => p.id === first.id)?.name).toBe("Renamed");

    presets.remove(second.id);
    expect(presets.getSnapshot()).toHaveLength(1);
  });
});
