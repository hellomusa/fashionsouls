/* Fashion Souls lab: shared helpers for UI prototypes. Not linked from the site. */
(function () {
  "use strict";
  const T = window.FashionSouls;
  const params = new URLSearchParams(location.search);
  const gameKey = T.getGame(params.get("game")) ? params.get("game") : "eldenring";

  /** In-memory outfit store: prototypes never touch the real saved outfit. */
  function miniStore(initial = {}) {
    const entry = (i) => ({ name: i.name, image: i.image, type: i.type });
    let outfit = Object.fromEntries(Object.entries(initial).map(([k, i]) => [k, entry(i)]));
    const fns = new Set();
    return {
      get: () => outfit,
      set(next) { outfit = { ...next }; fns.forEach((fn) => fn(outfit)); },
      put(slot, item) {
        const next = { ...outfit };
        if (item) next[slot] = { name: item.name, image: item.image, type: item.type };
        else delete next[slot];
        this.set(next);
      },
      subscribe(fn) { fns.add(fn); return () => fns.delete(fn); },
    };
  }

  const keyOf = (e) => `${e.name}|${e.image}`;
  const typeFor = (slot) => T.SLOTS.find((s) => s.id === slot).accepts[0];

  function rank(items, type, hexes, exclude = new Set()) {
    const labs = hexes.map(T.hexToLab);
    return items
      .filter((i) => i.type === type && !exclude.has(keyOf(i)))
      .map((item) => ({ item, score: labs.length ? Math.min(...labs.map((lab) => T.itemDistance(lab, item, 0.35))) : 0 }))
      .sort((a, b) => a.score - b.score);
  }

  async function ready() {
    const items = await T.loadCatalog(gameKey);
    const byKey = new Map(items.map((i) => [keyOf(i), i]));
    return { items, byKey, sets: T.armourSets(items) };
  }

  /** Game switcher links that keep the current page. */
  function gameLinks(node) {
    T.GAMES.forEach((g) => {
      node.append(T.h("a", { href: `?game=${g.key}`, "aria-current": g.key === gameKey ? "page" : null }, g.short || g.title));
    });
  }

  /** Outfit from an armour set: its pieces go in the slots named after their types. */
  const fromSet = (set) => Object.fromEntries(set.list.map((i) => [i.type, i]));

  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  window.Lab = { T, gameKey, miniStore, keyOf, typeFor, rank, ready, gameLinks, pick, fromSet };
})();
