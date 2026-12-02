/* Fashion Souls — home: showcase, one-colour-every-game demo, surprise me, covers. */
(function () {
  "use strict";

  const T = window.FashionSouls;
  const { h } = T;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);

  /* ---------------- Showcase ---------------- */

  const LOOKS = [
    { game: "eldenring", name: "Raging Wolf", items: ["Raging Wolf Helm", "Raging Wolf Armor", "Raging Wolf Gauntlets", "Raging Wolf Greaves", "Moonveil", "Carian Knight's Shield"] },
    { game: "ds3", name: "Wandering Alva", items: ["Alva Helm", "Alva Armor", "Alva Gauntlets", "Alva Leggings", "Gael's Greatsword", "Silver Knight Shield"] },
    { game: "bloodborne", name: "First Hunt", items: ["Hunter Hat", "Hunter Garb", "Hunter Gloves", "Hunter Trousers", "Saw Cleaver", "Hunter Pistol"] },
    { game: "ds2", name: "Faraam's Oath", items: ["Faraam Helm", "Faraam Armor", "Faraam Gauntlets", "Faraam Boots", "Heide Knight Sword", "Drangleic Shield"] },
    { game: "ds1", name: "Elite Knight", items: ["Elite Knight Helm", "Elite Knight Armor", "Elite Knight Gauntlets", "Elite Knight Leggings", "Longsword", "Grass Crest Shield"] },
    { game: "demonssouls", name: "Fluted Knight", items: ["Fluted Helm", "Fluted Armor", "Fluted Gauntlets", "Fluted Greaves", "Broad Sword", "Purple Flame Shield"] },
  ];

  async function resolve(look) {
    if (look.resolved) return look.resolved;
    const items = await T.loadCatalog(look.game);
    const byName = new Map(items.map((item) => [item.name, item]));
    const outfit = {};
    const used = new Set();
    look.items.forEach((name) => {
      const item = byName.get(name);
      if (!item) return;
      const slot = T.SLOTS.find((candidate) => candidate.accepts.includes(item.type) && !used.has(candidate.id));
      if (!slot) return;
      used.add(slot.id);
      outfit[slot.id] = { name: item.name, image: item.image, type: item.type };
    });
    const colours = Object.values(outfit).map((entry) => byName.get(entry.name).primaryColor);
    look.resolved = { outfit, colours };
    return look.resolved;
  }

  const stage = $("showcaseStage");
  const slides = [];
  let current = -1;
  let timer = null;

  function draw(slide) {
    if (!slide.scene) return;
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    slide.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    slide.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = slide.canvas.getContext("2d");
    ctx.clearRect(0, 0, slide.canvas.width, slide.canvas.height);
    // The page is the room: floor light only, with space below the feet.
    const frame = T.Figure.contentFrame(slide.scene, 0.06);
    frame.bottom -= 0.22;
    T.Figure.paint(ctx, slide.scene, { x: 0, y: 0, width: slide.canvas.width, height: slide.canvas.height }, { frame, glow: false });
  }

  function slide(index) {
    if (slides[index]) return slides[index];
    const canvas = document.createElement("canvas");
    canvas.className = "showcase-canvas";
    stage.append(canvas);
    const entry = { canvas, scene: null };
    entry.ready = (async () => {
      const look = LOOKS[index];
      const { outfit } = await resolve(look);
      entry.scene = await T.Figure.compose(look.game, outfit);
      draw(entry);
    })();
    slides[index] = entry;
    return entry;
  }

  async function show(index) {
    index = (index + LOOKS.length) % LOOKS.length;
    if (index === current) return;
    current = index;
    const look = LOOKS[index];
    const entry = slide(index);
    await entry.ready;
    if (current !== index) return;
    slides.forEach((other) => other && other.canvas.classList.toggle("is-active", other === entry));
    $("showcaseGame").textContent = T.getGame(look.game).title;
    $("showcaseName").textContent = look.name;
    $("showcaseCount").textContent = `${index + 1} / ${LOOKS.length}`;
    $("showcasePalette").replaceChildren(...look.resolved.colours.map((hex) => h("span", { style: { "--c": hex }, title: hex.toUpperCase() })));
    $("showcaseTry").href = `${look.game}-outfit.html`;
    slide((index + 1) % LOOKS.length);
  }

  function schedule() {
    clearInterval(timer);
    if (reduceMotion) return;
    timer = setInterval(() => !document.hidden && show(current + 1), 6000);
  }

  if (stage) {
    $("showcasePrev").addEventListener("click", () => {
      show(current - 1);
      schedule();
    });
    $("showcaseNext").addEventListener("click", () => {
      show(current + 1);
      schedule();
    });
    $("showcaseTry").addEventListener("click", async (event) => {
      event.preventDefault();
      const look = LOOKS[current];
      const { outfit } = await resolve(look);
      T.store.set(`${look.game}:outfit`, outfit);
      T.store.set(`${look.game}:outfit-name`, look.name);
      location.href = `${look.game}-outfit.html`;
    });
    const figure = $("showcase");
    figure.addEventListener("pointerenter", () => clearInterval(timer));
    figure.addEventListener("pointerleave", schedule);
    new ResizeObserver(() => slides.forEach((entry) => entry && draw(entry))).observe(stage);
    document.addEventListener("fashionsouls:theme", () => slides.forEach((entry) => entry && draw(entry)));
    show(Math.floor(Math.random() * LOOKS.length));
    schedule();
  }

  /* ---------------- One colour, every game ---------------- */

  const TINCTURES = [
    { name: "Or", hex: "#c9a23a" },
    { name: "Argent", hex: "#d6d4ce" },
    { name: "Gules", hex: "#9b2a24" },
    { name: "Azure", hex: "#2d4f8e" },
    { name: "Vert", hex: "#3c6a3a" },
    { name: "Purpure", hex: "#693b73" },
    { name: "Sable", hex: "#1c1b1a" },
    { name: "Tenné", hex: "#ad5f2a" },
  ];

  const tabs = $("tinctureTabs");
  const grid = $("matchGrid");
  const gameLinks = [...document.querySelectorAll(".game-card")];
  const baseHrefs = gameLinks.map((link) => link.getAttribute("href"));
  let catalogs = null;
  let chosen = TINCTURES[2];

  function loadAll() {
    if (!catalogs) {
      catalogs = Promise.all(T.GAMES.map((game) => T.loadCatalog(game.key).then((items) => ({ game, items }))));
    }
    return catalogs;
  }

  /** The closest armour to a colour across all games, at least one per game. */
  async function matches(hex, total = 12) {
    const lab = T.hexToLab(hex);
    const all = await loadAll();
    const perGame = all.map(({ game, items }) =>
      items
        .filter((item) => item.type !== "weapons")
        .map((item) => ({ game, item, d: T.itemDistance(lab, item, 0.3) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 4)
    );
    const picked = [];
    for (let round = 0; picked.length < total && round < 4; round++) {
      perGame.forEach((list) => list[round] && picked.length < total && picked.push(list[round]));
    }
    return picked.sort((a, b) => a.d - b.d);
  }

  async function choose(tincture) {
    chosen = tincture;
    tabs.querySelectorAll("button").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.hex === tincture.hex)));
    // Carry the colour into whichever game is opened next.
    gameLinks.forEach((link, i) => (link.href = `${baseHrefs[i]}?c=${tincture.hex.slice(1)}`));
    grid.classList.add("is-loading");
    const results = await matches(tincture.hex);
    if (chosen !== tincture) return;
    grid.replaceChildren(
      ...results.map(({ game, item }) =>
        h(
          "a",
          { class: "match", href: `${game.key}.html?c=${tincture.hex.slice(1)}`, title: `${item.name}, ${game.title}` },
          h("span", { class: "match-media" }, h("img", { src: T.iconUrl(game.key, item), alt: "", loading: "lazy", decoding: "async" })),
          h("span", { class: "match-name" }, item.name),
          h("span", { class: "match-game" }, game.short || game.title)
        )
      )
    );
    grid.classList.remove("is-loading");
  }

  if (tabs) {
    tabs.replaceChildren(
      ...TINCTURES.map((tincture) =>
        h("button", {
          class: "tincture",
          type: "button",
          role: "tab",
          style: { "--c": tincture.hex },
          dataset: { hex: tincture.hex },
          title: tincture.name,
          "aria-label": tincture.name,
          onclick: () => choose(tincture),
        })
      )
    );
    tabs.querySelectorAll("button").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.hex === chosen.hex)));
    // Fetch the six catalogs only once the section is near the viewport.
    new IntersectionObserver((entries, observer) => {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      choose(chosen);
    }, { rootMargin: "200px" }).observe(grid);
  }

  /* ---------------- Surprise me ---------------- */

  const surprise = $("heroSurprise");
  surprise?.addEventListener("click", async () => {
    surprise.disabled = true;
    try {
      const game = T.GAMES[Math.floor(Math.random() * T.GAMES.length)];
      const items = await T.loadCatalog(game.key);
      const byKey = new Map(items.map((item) => [`${item.name}|${item.image}`, item]));
      T.store.set(`${game.key}:outfit`, T.Stylist.shuffle(items, {}, byKey));
      T.store.set(`${game.key}:outfit-name`, "");
      location.href = `${game.key}-outfit.html`;
    } catch (error) {
      console.error(error);
      surprise.disabled = false;
    }
  });

  /* ---------------- Covers: play the animated art on hover ---------------- */

  if (!reduceMotion && window.matchMedia("(hover: hover)").matches) {
    gameLinks.forEach((card) => {
      const img = card.querySelector("img[data-animated]");
      if (!img) return;
      const still = img.getAttribute("src");
      let preloaded = null;
      const play = () => {
        if (!preloaded) {
          preloaded = new Image();
          preloaded.src = img.dataset.animated;
        }
        const swap = () => card.matches(":hover, :focus-visible") && (img.src = img.dataset.animated);
        if (preloaded.complete) swap();
        else preloaded.addEventListener("load", swap, { once: true });
      };
      const stop = () => (img.src = still);
      card.addEventListener("pointerenter", play);
      card.addEventListener("focus", play);
      card.addEventListener("pointerleave", stop);
      card.addEventListener("blur", stop);
    });
  }
})();
