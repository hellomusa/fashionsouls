/* Tincture — home: outfit showcase, start-from-a-colour, surprise me, cover animation. */
(function () {
  "use strict";

  const T = window.Tincture;
  const { h } = T;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- Showcase ---------------- */

  const LOOKS = [
    { game: "eldenring", name: "Raging Wolf", items: ["Raging Wolf Helm", "Raging Wolf Armor", "Raging Wolf Gauntlets", "Raging Wolf Greaves", "Moonveil", "Carian Knight's Shield"] },
    { game: "ds3", name: "Wandering Alva", items: ["Alva Helm", "Alva Armor", "Alva Gauntlets", "Alva Leggings", "Gael's Greatsword", "Silver Knight Shield"] },
    { game: "bloodborne", name: "First Hunt", items: ["Hunter Hat", "Hunter Garb", "Hunter Gloves", "Hunter Trousers", "Saw Cleaver", "Hunter Pistol"] },
    { game: "ds2", name: "Faraam's Oath", items: ["Faraam Helm", "Faraam Armor", "Faraam Gauntlets", "Faraam Boots", "Heide Knight Sword", "Drangleic Shield"] },
    { game: "ds1", name: "Elite Knight", items: ["Elite Knight Helm", "Elite Knight Armor", "Elite Knight Gauntlets", "Elite Knight Leggings", "Longsword", "Grass Crest Shield"] },
    { game: "demonssouls", name: "Fluted Knight", items: ["Fluted Helm", "Fluted Armor", "Fluted Gauntlets", "Fluted Greaves", "Broad Sword", "Purple Flame Shield"] },
  ];

  const el = {
    stage: document.getElementById("showcaseStage"),
    game: document.getElementById("showcaseGame"),
    name: document.getElementById("showcaseName"),
    palette: document.getElementById("showcasePalette"),
    dots: document.getElementById("showcaseDots"),
    tryLook: document.getElementById("showcaseTry"),
    swatches: document.getElementById("heroSwatches"),
    surprise: document.getElementById("heroSurprise"),
    note: document.getElementById("gamesNote"),
  };

  /** Resolve a look's item names into an outfit for its game. */
  async function resolve(look) {
    if (look.resolved) return look.resolved;
    const items = await T.loadCatalog(look.game);
    const byName = new Map(items.map((item) => [item.name, item]));
    const outfit = {};
    const used = new Set();
    look.items.forEach((name) => {
      const item = byName.get(name);
      if (!item) return;
      const slots = T.SLOTS.filter((slot) => slot.accepts[0] === item.type || slot.accepts.includes(item.type));
      const slot = slots.find((candidate) => !used.has(candidate.id));
      if (!slot) return;
      used.add(slot.id);
      outfit[slot.id] = { name: item.name, image: item.image, type: item.type };
    });
    const colours = Object.values(outfit)
      .map((entry) => byName.get(entry.name))
      .map((item) => item.primaryColor);
    look.resolved = { outfit, colours };
    return look.resolved;
  }

  const slides = [];
  let current = -1;
  let timer = null;

  function slideCanvas(index) {
    if (slides[index]) return slides[index];
    const canvas = document.createElement("canvas");
    canvas.className = "showcase-canvas";
    el.stage.append(canvas);
    const slide = { canvas, ready: null };
    slide.ready = (async () => {
      const look = LOOKS[index];
      const { outfit } = await resolve(look);
      const scene = await T.Figure.compose(look.game, outfit);
      slide.scene = scene;
      draw(slide);
    })();
    slides[index] = slide;
    return slide;
  }

  function draw(slide) {
    if (!slide.scene) return;
    const rect = el.stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    slide.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    slide.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = slide.canvas.getContext("2d");
    ctx.clearRect(0, 0, slide.canvas.width, slide.canvas.height);
    // No room glow here (the page is the room); keep the floor light, with space
    // below the feet so it fades out instead of meeting the canvas edge.
    const frame = T.Figure.contentFrame(slide.scene, 0.06);
    frame.bottom -= 0.22;
    T.Figure.paint(ctx, slide.scene, { x: 0, y: 0, width: slide.canvas.width, height: slide.canvas.height }, {
      frame,
      glow: false,
    });
  }

  async function show(index) {
    index = (index + LOOKS.length) % LOOKS.length;
    if (index === current) return;
    current = index;
    const look = LOOKS[index];
    const slide = slideCanvas(index);
    el.dots.querySelectorAll("button").forEach((dot, i) => dot.setAttribute("aria-selected", String(i === index)));
    await slide.ready;
    if (current !== index) return;
    slides.forEach((other) => other && other.canvas.classList.toggle("is-active", other === slide));
    const { colours } = look.resolved;
    el.game.textContent = T.getGame(look.game).title;
    el.name.textContent = look.name;
    el.palette.replaceChildren(...colours.map((hex) => h("span", { style: { "--c": hex }, title: hex.toUpperCase() })));
    el.tryLook.href = `${look.game}-outfit.html`;
    // Warm the next slide so the transition is instant.
    slideCanvas((index + 1) % LOOKS.length);
  }

  function schedule() {
    clearInterval(timer);
    if (reduceMotion) return;
    timer = setInterval(() => {
      if (!document.hidden) show(current + 1);
    }, 5200);
  }

  if (el.stage) {
    el.dots.replaceChildren(
      ...LOOKS.map((look, index) =>
        h("button", {
          type: "button",
          role: "tab",
          "aria-label": `${look.name} (${T.getGame(look.game).title})`,
          onclick: () => {
            show(index);
            schedule();
          },
        })
      )
    );

    el.tryLook.addEventListener("click", async (event) => {
      event.preventDefault();
      const look = LOOKS[current];
      const { outfit } = await resolve(look);
      T.store.set(`${look.game}:outfit`, outfit);
      T.store.set(`${look.game}:outfit-name`, look.name);
      location.href = `${look.game}-outfit.html`;
    });

    const figure = document.getElementById("showcase");
    figure.addEventListener("pointerenter", () => clearInterval(timer));
    figure.addEventListener("pointerleave", schedule);
    new ResizeObserver(() => slides.forEach((slide) => slide && draw(slide))).observe(el.stage);
    document.addEventListener("tincture:theme", () => slides.forEach((slide) => slide && draw(slide)));

    show(Math.floor(Math.random() * LOOKS.length));
    schedule();
  }

  /* ---------------- Start from a colour ---------------- */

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
  const gameLinks = [...document.querySelectorAll(".game-card")];
  const baseHrefs = gameLinks.map((link) => link.getAttribute("href"));

  function chooseColour(tincture) {
    const already = el.swatches.querySelector(`[data-hex="${tincture.hex}"]`).classList.contains("is-active");
    el.swatches.querySelectorAll(".swatch").forEach((swatch) => swatch.classList.toggle("is-active", !already && swatch.dataset.hex === tincture.hex));
    gameLinks.forEach((link, i) => {
      link.href = already ? baseHrefs[i] : `${baseHrefs[i]}?c=${tincture.hex.slice(1)}`;
      link.style.setProperty("--pick", already ? "" : tincture.hex);
      link.classList.toggle("has-pick", !already);
    });
    el.note.hidden = already;
    if (!already) {
      el.note.replaceChildren(h("span", { class: "colour-dot", style: { "--c": tincture.hex } }), `${tincture.name}: now pick a game`);
      document.getElementById("games").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
  }

  if (el.swatches) {
    el.swatches.replaceChildren(
      ...TINCTURES.map((tincture) =>
        h("button", {
          class: "swatch swatch--lg",
          type: "button",
          style: { "--c": tincture.hex },
          dataset: { hex: tincture.hex },
          title: tincture.name,
          "aria-label": `Start from ${tincture.name}`,
          onclick: () => chooseColour(tincture),
        })
      )
    );
  }

  /* ---------------- Surprise me ---------------- */

  el.surprise?.addEventListener("click", async () => {
    el.surprise.disabled = true;
    try {
      const game = T.GAMES[Math.floor(Math.random() * T.GAMES.length)];
      const items = await T.loadCatalog(game.key);
      const byKey = new Map(items.map((item) => [`${item.name}|${item.image}`, item]));
      const outfit = T.Stylist.shuffle(items, {}, byKey);
      T.store.set(`${game.key}:outfit`, outfit);
      T.store.set(`${game.key}:outfit-name`, "");
      location.href = `${game.key}-outfit.html`;
    } catch (error) {
      console.error(error);
      el.surprise.disabled = false;
    }
  });

  /* ---------------- Cover animation on hover ---------------- */

  const canHover = window.matchMedia("(hover: hover)").matches;
  if (!reduceMotion && canHover) {
    gameLinks.forEach((card) => {
      const img = card.querySelector("img[data-animated]");
      if (!img) return;
      const still = img.getAttribute("src");
      const animated = img.dataset.animated;
      let preloaded = null;
      const play = () => {
        if (!preloaded) {
          preloaded = new Image();
          preloaded.src = animated;
        }
        const swap = () => {
          if (card.matches(":hover, :focus-visible")) img.src = animated;
        };
        if (preloaded.complete) swap();
        else preloaded.addEventListener("load", swap, { once: true });
      };
      const stop = () => {
        img.src = still;
      };
      card.addEventListener("pointerenter", play);
      card.addEventListener("focus", play);
      card.addEventListener("pointerleave", stop);
      card.addEventListener("blur", stop);
    });
  }
})();
