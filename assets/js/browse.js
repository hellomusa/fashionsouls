/* Fashion Souls — wardrobe (browse) page. */
(function () {
  "use strict";

  const T = window.FashionSouls;
  const { h, icon } = T;
  const main = document.querySelector("main.browse");
  if (!main) return;

  const gameKey = main.dataset.game;
  const game = T.getGame(gameKey);
  const outfit = T.createOutfitStore(gameKey);
  const owned = T.createOwnedStore(gameKey);

  const DEFAULTS = { weight: 0.5, tolerance: 12, size: 160 };
  const prefs = { ...DEFAULTS, ...T.store.get("browse-prefs", {}) };
  prefs.tolerance = Math.min(30, Math.max(4, Number(prefs.tolerance) || DEFAULTS.tolerance));

  // Heraldic tinctures, plus a couple of neutrals that suit the games.
  const TINCTURES = [
    { name: "Or", hex: "#c9a23a" },
    { name: "Argent", hex: "#d6d4ce" },
    { name: "Gules", hex: "#9b2a24" },
    { name: "Azure", hex: "#2d4f8e" },
    { name: "Vert", hex: "#3c6a3a" },
    { name: "Purpure", hex: "#693b73" },
    { name: "Sable", hex: "#1c1b1a" },
    { name: "Tenné", hex: "#ad5f2a" },
    { name: "Sanguine", hex: "#6c2420" },
    { name: "Murrey", hex: "#7a3550" },
    { name: "Bone", hex: "#c9bc9b" },
    { name: "Ash", hex: "#6c6965" },
  ];

  const state = {
    items: [],
    byKey: new Map(),
    query: "",
    colour: null,
    types: new Set(),
    cards: new Map(),
    visible: [],
  };

  const el = {
    grid: document.getElementById("grid"),
    count: document.getElementById("resultCount"),
    search: document.getElementById("searchInput"),
    chips: document.getElementById("typeChips"),
    colourMenu: document.querySelector(".colour-menu"),
    colourInput: document.getElementById("colourInput"),
    hexInput: document.getElementById("hexInput"),
    colourChip: document.getElementById("colourChip"),
    swatches: document.getElementById("presetSwatches"),
    weight: document.getElementById("weightRange"),
    weightOut: document.getElementById("weightOut"),
    tolerance: document.getElementById("toleranceRange"),
    toleranceOut: document.getElementById("toleranceOut"),
    size: document.getElementById("sizeRange"),
    sizeOut: document.getElementById("sizeOut"),
    resetTune: document.getElementById("resetTune"),
    panel: document.getElementById("outfitPanel"),
    bar: document.getElementById("outfitBar"),
    backdrop: document.getElementById("sheetBackdrop"),
    dialog: document.getElementById("itemDialog"),
  };

  const keyOf = (entry) => `${entry.name}|${entry.image}`;
  const isMobile = () => window.matchMedia("(max-width: 959px)").matches;

  /* ---------------- URL state ---------------- */

  function readUrl() {
    const params = new URLSearchParams(location.search);
    state.query = params.get("q") || "";
    const colour = T.normalizeHex(params.get("c") || "");
    state.colour = colour;
    (params.get("t") || "")
      .split(",")
      .filter((type) => T.TYPES.includes(type))
      .forEach((type) => state.types.add(type));
    state.sets = params.get("view") === "sets";
  }

  let urlTimer = null;
  function writeUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const params = new URLSearchParams();
      if (state.query) params.set("q", state.query);
      if (state.colour) params.set("c", state.colour.slice(1));
      if (state.types.size) params.set("t", [...state.types].join(","));
      if (state.sets) params.set("view", "sets");
      const query = params.toString();
      history.replaceState(null, "", query ? `?${query}` : location.pathname);
    }, 250);
  }

  /* ---------------- Filtering ---------------- */

  function compute() {
    const query = state.query.trim().toLowerCase();
    let list = state.items.filter(
      (item) =>
        (state.types.size === 0 || state.types.has(item.type)) &&
        (!state.ownedOnly || owned.has(item)) &&
        (!query || item.name.toLowerCase().includes(query))
    );

    state.match = new Map();
    if (state.colour) {
      const lab = T.hexToLab(state.colour);
      list = list
        .map((item) => ({ item, distance: T.itemDistance(lab, item, prefs.weight) }))
        .filter((entry) => entry.distance <= prefs.tolerance)
        .sort((a, b) => a.distance - b.distance)
        .map((entry) => {
          // Friendly closeness score: 0 distance → 100%, 30 → 0%.
          state.match.set(entry.item.id, Math.max(1, Math.round(100 - (entry.distance / 30) * 100)));
          return entry.item;
        });
    }
    return list;
  }

  /* ---------------- Sets view ---------------- */

  function computeSets() {
    const query = state.query.trim().toLowerCase();
    let sets = T.armourSets(state.items).filter(
      (set) =>
        (!query || set.name.toLowerCase().includes(query) || set.list.some((item) => item.name.toLowerCase().includes(query))) &&
        (!state.ownedOnly || set.list.every((item) => owned.has(item)))
    );
    if (state.colour) {
      // A set matches by its average distance: the whole look, not one piece.
      const lab = T.hexToLab(state.colour);
      sets = sets
        .map((set) => ({ set, d: set.list.reduce((sum, item) => sum + T.itemDistance(lab, item, prefs.weight), 0) / set.list.length }))
        .filter((entry) => entry.d <= prefs.tolerance * 1.25)
        .sort((a, b) => a.d - b.d)
        .map((entry) => ({ ...entry.set, match: Math.max(1, Math.round(100 - (entry.d / 30) * 100)) }));
    }
    return sets;
  }

  function setCard(set) {
    const worn = set.list.every((item) => outfit.has(item));
    return h(
      "article",
      { class: `card set-card${worn ? " is-equipped" : ""}`, dataset: { set: set.key, ...(set.match ? { match: `${set.match}%` } : {}) } },
      h(
        "button",
        { class: "card-media set-media", type: "button", "aria-label": `Wear the ${set.name} set` },
        ["head", "chest", "hands", "legs"].map((type) =>
          set.pieces[type]
            ? h("img", { src: T.iconUrl(gameKey, set.pieces[type]), alt: "", loading: "lazy", decoding: "async" })
            : h("span", { class: "set-gap" })
        )
      ),
      ownButton(`the whole ${set.name} set`, set.list.every((item) => owned.has(item))),
      h(
        "div",
        { class: "card-body" },
        h("p", { class: "card-name" }, set.name, h("span", { class: "set-count" }, ` · ${set.list.length} pieces`)),
        h("div", { class: "palette" }, set.list.map((item) => h("span", { class: "swatch", style: { "--c": item.primaryColor }, "aria-hidden": "true" })))
      )
    );
  }

  function wearSet(key) {
    const set = T.armourSets(state.items).find((entry) => entry.key === key);
    if (!set) return;
    const next = { ...outfit.get() };
    ["head", "chest", "hands", "legs"].forEach((type) => {
      if (set.pieces[type]) next[type] = { name: set.pieces[type].name, image: set.pieces[type].image, type };
      else delete next[type];
    });
    outfit.replace(next);
    T.toast(`${set.name} set`);
    undoable(() => outfit.undo());
  }

  /** Mark every piece of a set as owned, or unmark them all if they all are. */
  function toggleSetOwned(key) {
    const set = T.armourSets(state.items).find((entry) => entry.key === key);
    if (!set) return;
    const all = set.list.every((item) => owned.has(item));
    set.list.forEach((item) => {
      if (owned.has(item) === all) owned.toggle(item);
    });
    T.toast(all ? `${set.name} set unmarked` : `${set.name} set owned`);
  }

  function renderSets() {
    const sets = computeSets();
    renderToken++;
    el.grid.classList.add("is-sets");
    el.grid.replaceChildren(...(sets.length ? sets.map(setCard) : [emptyState()]));
    el.count.textContent = `${sets.length} ${sets.length === 1 ? "set" : "sets"}`;
    writeUrl();
  }

  function render() {
    if (state.sets) {
      renderSets();
      return;
    }
    el.grid.classList.remove("is-sets");
    const list = compute();
    state.visible = list;

    if (!list.length) {
      renderToken++;
      el.grid.replaceChildren(emptyState());
    } else {
      fillGrid(list);
    }

    const total = state.items.length;
    const filtered = list.length !== total;
    if (state.colour) {
      el.count.textContent = `${list.length.toLocaleString()} ${list.length === 1 ? "match" : "matches"}`;
    } else {
      el.count.textContent = filtered
        ? `${list.length.toLocaleString()} of ${total.toLocaleString()} pieces`
        : `${total.toLocaleString()} pieces`;
    }
    writeUrl();
  }

  /* Paint the first screenful at once and the rest over the next frames,
     so typing and tapping never wait on a thousand cards. */
  const FIRST_CHUNK = 48;
  const CHUNK = 160;
  let renderToken = 0;

  function prepared(item) {
    const card = cardFor(item);
    const score = state.match.get(item.id);
    if (score) card.dataset.match = `${score}%`;
    else delete card.dataset.match;
    return card;
  }

  function fillGrid(list) {
    const token = ++renderToken;
    el.grid.replaceChildren(...list.slice(0, FIRST_CHUNK).map(prepared));
    let index = FIRST_CHUNK;
    const next = () => {
      if (token !== renderToken || index >= list.length) return;
      const fragment = document.createDocumentFragment();
      list.slice(index, index + CHUNK).forEach((item) => fragment.append(prepared(item)));
      el.grid.append(fragment);
      index += CHUNK;
      requestAnimationFrame(() => setTimeout(next, 0));
    };
    if (index < list.length) requestAnimationFrame(() => setTimeout(next, 0));
  }

  function emptyState() {
    const actions = [];
    if (state.colour && prefs.tolerance < 30) {
      actions.push(
        h("button", {
          class: "btn",
          type: "button",
          onclick: () => {
            setPref("tolerance", Math.min(30, prefs.tolerance + 6));
            render();
          },
        }, "Widen the search")
      );
    }
    actions.push(h("button", { class: "btn btn--text", type: "button", onclick: resetFilters }, "Clear filters"));
    return h(
      "div",
      { class: "empty" },
      h("p", { class: "empty-title" }, "Only ash here."),
      h("p", { class: "muted" }, state.colour
        ? "Nothing burns close to this colour."
        : "Try another name or slot."),
      h("div", { class: "empty-actions" }, actions)
    );
  }

  function resetFilters() {
    state.query = "";
    el.search.value = "";
    state.types.clear();
    setColour(null, { silent: true });
    syncChips();
    render();
  }

  /* ---------------- Cards ---------------- */

  function palette(item, className = "palette") {
    const colours = [item.primaryColor, ...item.secondaryColors].slice(0, 3);
    return h(
      "div",
      { class: className },
      colours.map((hex, index) =>
        h("button", {
          class: "swatch",
          type: "button",
          style: { "--c": hex },
          dataset: { hex },
          title: `${index === 0 ? "Main" : "Accent"} ${hex.toUpperCase()} — match this colour`,
          "aria-label": `Match colour ${hex.toUpperCase()}`,
        })
      )
    );
  }

  function cardFor(item) {
    if (state.cards.has(item.id)) return state.cards.get(item.id);
    const card = h(
      "article",
      { class: "card", draggable: "true", dataset: { id: item.id } },
      h(
        "button",
        { class: "card-media", type: "button", "aria-label": `${item.name}: details` },
        h("img", {
          src: T.iconUrl(gameKey, item),
          alt: "",
          loading: "lazy",
          decoding: "async",
          width: "200",
          height: "200",
          draggable: "false",
        })
      ),
      h("div", { class: "card-body" }, h("p", { class: "card-name", title: item.name }, item.name), palette(item)),
      h(
        "button",
        { class: "card-add", type: "button", "aria-label": `Add ${item.name} to outfit`, title: "Add to outfit" },
        icon("plus", 16),
        icon("check", 16)
      ),
      ownButton(`${item.name}`, owned.has(item))
    );
    state.cards.set(item.id, card);
    if (outfit.has(item)) card.classList.add("is-equipped");
    if (owned.has(item)) card.classList.add("is-owned");
    return card;
  }

  /** Lozenge toggle in the corner of a card: owned (lit) or not (unlit). */
  function ownButton(label, isOwned) {
    return h("button", {
      class: "card-own",
      type: "button",
      "aria-pressed": String(isOwned),
      "aria-label": `I have ${label}`,
      title: isOwned ? "Owned (click to unmark)" : "Mark as owned",
    });
  }

  function syncOwnButton(button, isOwned) {
    button.setAttribute("aria-pressed", String(isOwned));
    button.title = isOwned ? "Owned (click to unmark)" : "Mark as owned";
  }

  function itemFromEvent(event) {
    const card = event.target.closest(".card");
    return card ? state.items[Number(card.dataset.id)] : null;
  }

  function toggleEquip(item) {
    const entries = Object.entries(outfit.get());
    const existing = entries.find(([, entry]) => entry.name === item.name && entry.image === item.image);
    if (existing) {
      outfit.remove(existing[0]);
      T.toast(`Removed: ${item.name}`);
      return;
    }
    const slotId = outfit.equip(item);
    const slot = T.SLOTS.find((entry) => entry.id === slotId);
    T.toast(item.name);
  }

  el.grid.addEventListener("click", (event) => {
    const setNode = event.target.closest(".set-card");
    if (setNode && event.target.closest(".card-own")) {
      toggleSetOwned(setNode.dataset.set);
      return;
    }
    if (setNode) {
      wearSet(setNode.dataset.set);
      return;
    }
    if (event.target.closest(".card-own")) {
      const own = itemFromEvent(event);
      if (own) owned.toggle(own);
      return;
    }
    const swatch = event.target.closest(".swatch");
    if (swatch) {
      setColour(swatch.dataset.hex);
      scrollToTop();
      return;
    }
    const item = itemFromEvent(event);
    if (!item) return;
    if (event.target.closest(".card-add")) {
      toggleEquip(item);
      return;
    }
    if (event.target.closest(".card-media")) openItem(item);
  });

  el.grid.addEventListener("dragstart", (event) => {
    const item = itemFromEvent(event);
    if (!item) return;
    event.dataTransfer.setData("application/x-fashionsouls-item", String(item.id));
    event.dataTransfer.setData("text/plain", item.name);
    event.dataTransfer.effectAllowed = "copy";
    const img = event.target.closest(".card")?.querySelector("img");
    if (img) event.dataTransfer.setDragImage(img, img.width / 2, img.height / 2);
    document.body.classList.add("is-dragging");
  });

  el.grid.addEventListener("dragend", () => {
    document.body.classList.remove("is-dragging");
    el.panel.querySelectorAll(".is-drop").forEach((node) => node.classList.remove("is-drop"));
  });

  function syncEquipped() {
    const equipped = new Set(Object.values(outfit.get()).map(keyOf));
    state.cards.forEach((card, id) => {
      card.classList.toggle("is-equipped", equipped.has(keyOf(state.items[id])));
    });
  }

  function syncOwned() {
    state.cards.forEach((card, id) => {
      const isOwned = owned.has(state.items[id]);
      card.classList.toggle("is-owned", isOwned);
      const button = card.querySelector(".card-own");
      if (button) syncOwnButton(button, isOwned);
    });
    const chip = el.chips.querySelector("[data-owned]");
    if (chip) chip.querySelector(".chip-count").textContent = owned.count();
  }

  /* ---------------- Type chips ---------------- */

  function buildChips() {
    const counts = {};
    state.items.forEach((item) => {
      counts[item.type] = (counts[item.type] || 0) + 1;
    });
    const all = h("button", { class: "chip", type: "button", dataset: { type: "" } }, "All");
    const chips = T.TYPES.filter((type) => counts[type]).map((type) =>
      h(
        "button",
        { class: "chip", type: "button", dataset: { type } },
        T.typeLabel(type, game),
        h("span", { class: "chip-count" }, counts[type])
      )
    );
    const ownedChip = h(
      "button",
      { class: "chip chip--owned", type: "button", dataset: { owned: "" }, title: "Only pieces you've marked as owned" },
      "Owned",
      h("span", { class: "chip-count" }, owned.count())
    );
    const setCount = T.armourSets(state.items).length;
    const setsChip = setCount
      ? h("button", { class: "chip", type: "button", dataset: { sets: "" }, title: "Whole armour sets" }, "Sets", h("span", { class: "chip-count" }, setCount))
      : null;
    el.chips.replaceChildren(all, setsChip, ...chips, h("span", { class: "chip-sep", "aria-hidden": "true" }), ownedChip);
    syncChips();
  }

  function syncChips() {
    el.chips.querySelectorAll(".chip[data-type]").forEach((chip) => {
      const type = chip.dataset.type;
      const active = !state.sets && (type ? state.types.has(type) : state.types.size === 0);
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });
    const setsChip = el.chips.querySelector("[data-sets]");
    if (setsChip) {
      setsChip.classList.toggle("is-active", Boolean(state.sets));
      setsChip.setAttribute("aria-pressed", String(Boolean(state.sets)));
    }
    // Keep the selected tab visible in the scrolling row on phones.
    const active = el.chips.querySelector(".chip.is-active");
    if (active && el.chips.scrollWidth > el.chips.clientWidth) active.scrollIntoView({ block: "nearest", inline: "nearest" });
    const ownedChip = el.chips.querySelector("[data-owned]");
    if (ownedChip) {
      ownedChip.classList.toggle("is-active", Boolean(state.ownedOnly));
      ownedChip.setAttribute("aria-pressed", String(Boolean(state.ownedOnly)));
    }
  }

  el.chips.addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    if (chip.dataset.sets !== undefined) {
      state.sets = !state.sets;
      if (state.sets) state.types.clear();
      syncChips();
      render();
      return;
    }
    if (chip.dataset.owned !== undefined) {
      state.ownedOnly = !state.ownedOnly;
      if (state.ownedOnly && !owned.count()) T.toast("Mark pieces you own from their details");
      syncChips();
      render();
      return;
    }
    const type = chip.dataset.type;
    state.sets = false;
    if (!type) state.types.clear();
    else if (state.types.has(type)) state.types.delete(type);
    else state.types.add(type);
    syncChips();
    render();
  });

  function showOnly(types) {
    state.types = new Set(types);
    syncChips();
    render();
    scrollToTop();
  }

  /* ---------------- Search ---------------- */

  let searchTimer = null;
  el.search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = el.search.value;
      render();
    }, 80);
  });

  el.search.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && el.search.value) {
      event.stopPropagation();
      el.search.value = "";
      state.query = "";
      render();
    }
  });

  document.addEventListener("keydown", (event) => {
    const tag = document.activeElement?.tagName;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && tag !== "INPUT" && !el.dialog.open) {
      if (outfit.undo()) event.preventDefault();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.metaKey || event.ctrlKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || el.dialog.open) return;
    event.preventDefault();
    el.search.focus();
    el.search.select();
  });

  /* ---------------- Colour ---------------- */

  function setColour(hex, options = {}) {
    const value = hex ? T.normalizeHex(hex) : null;
    state.colour = value;

    el.colourChip.hidden = !value;
    if (value) {
      el.colourChip.querySelector(".colour-dot").style.setProperty("--c", value);
      el.colourChip.querySelector(".chip-text").textContent = value.toUpperCase();
      el.colourChip.setAttribute("aria-label", `Clear colour ${value.toUpperCase()}`);
      el.colourInput.value = value;
      if (document.activeElement !== el.hexInput) el.hexInput.value = value.toUpperCase();
    } else {
      el.hexInput.value = "";
    }
    el.swatches.querySelectorAll(".swatch").forEach((swatch) => {
      swatch.classList.toggle("is-active", swatch.dataset.hex === value);
    });
    if (!options.silent) render();
  }

  el.swatches.replaceChildren(
    ...TINCTURES.map((tincture) =>
      h("button", {
        class: "swatch swatch--lg",
        type: "button",
        style: { "--c": tincture.hex },
        dataset: { hex: tincture.hex },
        title: `${tincture.name} ${tincture.hex.toUpperCase()}`,
        "aria-label": `${tincture.name}`,
      })
    )
  );

  el.swatches.addEventListener("click", (event) => {
    const swatch = event.target.closest(".swatch");
    if (!swatch) return;
    setColour(swatch.dataset.hex);
    el.colourMenu.removeAttribute("open");
  });

  let pickerFrame = 0;
  el.colourInput.addEventListener("input", () => {
    cancelAnimationFrame(pickerFrame);
    pickerFrame = requestAnimationFrame(() => setColour(el.colourInput.value));
  });

  el.hexInput.addEventListener("input", () => {
    const value = T.normalizeHex(el.hexInput.value);
    if (value && el.hexInput.value.replace("#", "").length === 6) setColour(value);
  });
  el.hexInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      const value = T.normalizeHex(el.hexInput.value);
      if (value) {
        setColour(value);
        el.colourMenu.removeAttribute("open");
      } else {
        el.hexInput.classList.add("is-invalid");
        setTimeout(() => el.hexInput.classList.remove("is-invalid"), 600);
      }
    }
  });

  el.colourMenu.addEventListener("toggle", () => {
    if (el.colourMenu.open && !isMobile()) {
      el.hexInput.focus();
      el.hexInput.select();
    }
  });

  el.colourChip.addEventListener("click", () => setColour(null));

  /* ---------------- Tune ---------------- */

  function setPref(name, value) {
    prefs[name] = value;
    T.store.set("browse-prefs", prefs);
    syncTune();
  }

  function syncTune() {
    el.weight.value = prefs.weight;
    el.weightOut.textContent = `${Math.round(prefs.weight * 100)}%`;
    el.tolerance.value = prefs.tolerance;
    el.toleranceOut.textContent = String(prefs.tolerance);
    el.size.value = prefs.size;
    el.sizeOut.textContent = prefs.size <= 130 ? "Small" : prefs.size >= 200 ? "Large" : "Medium";
    el.grid.style.setProperty("--card-min", `${prefs.size}px`);
  }

  el.weight.addEventListener("input", () => {
    setPref("weight", Number(el.weight.value));
    if (state.colour) render();
  });
  el.tolerance.addEventListener("input", () => {
    setPref("tolerance", Number(el.tolerance.value));
    if (state.colour) render();
  });
  el.size.addEventListener("input", () => setPref("size", Number(el.size.value)));
  el.resetTune.addEventListener("click", () => {
    Object.assign(prefs, DEFAULTS);
    T.store.set("browse-prefs", prefs);
    syncTune();
    if (state.colour) render();
  });

  /* ---------------- Outfit panel ---------------- */

  function fullItem(entry) {
    return entry ? state.byKey.get(keyOf(entry)) || null : null;
  }

  // Live preview of the outfit, kept across panel re-renders.
  const preview = h("a", { class: "panel-figure", href: `${gameKey}-outfit.html`, "aria-label": "Open outfit" });
  let previewMounted = false;

  function renderPanel() {
    const current = outfit.get();
    const count = outfit.count();

    const slots = T.SLOTS.map((slot) => {
      const entry = current[slot.id];
      const thumb = entry
        ? h("img", { src: T.iconUrl(gameKey, entry), alt: "", draggable: "false" })
        : h("span", { class: "slot-empty-mark" });
      return h(
        "li",
        { class: `slot${entry ? " is-filled" : ""}`, dataset: { slot: slot.id } },
        h(
          "button",
          {
            class: "slot-main",
            type: "button",
            title: entry ? entry.name : `Show ${slot.label.toLowerCase()} pieces`,
          },
          h("span", { class: "slot-thumb" }, thumb),
          h(
            "span",
            { class: "slot-text" },
            h("span", { class: "slot-label" }, slot.id === "off" && game.offhand ? `Off hand` : slot.label),
            h("span", { class: "slot-item" }, entry ? entry.name : "Empty")
          )
        ),
        entry
          ? h("button", { class: "slot-remove", type: "button", "aria-label": `Remove ${entry.name}`, title: "Remove" }, icon("close", 14))
          : null
      );
    });

    const colours = Object.values(current)
      .map(fullItem)
      .filter(Boolean)
      .map((item) => item.primaryColor);

    el.panel.replaceChildren(
      h(
        "div",
        { class: "panel-head" },
        h("h2", { class: "panel-title" }, "Outfit"),
        h("span", { class: "muted" }, `${count} of ${T.SLOTS.length}`),
        h("button", { class: "icon-btn panel-close", type: "button", "aria-label": "Close outfit", onclick: () => setSheet(false) }, icon("close"))
      ),
      preview,
      h("ul", { class: "slot-list" }, slots),
      colours.length
        ? h(
            "div",
            { class: "outfit-palette", "aria-label": "Outfit palette" },
            colours.map((hex) =>
              h("button", {
                class: "swatch",
                type: "button",
                style: { "--c": hex },
                dataset: { hex },
                title: `Match ${hex.toUpperCase()}`,
                "aria-label": `Match colour ${hex.toUpperCase()}`,
              })
            )
          )
        : h("p", { class: "panel-hint" }, isTouch() ? "Tap + on a piece to try it on." : "Press + on a piece, or drag it here."),
      h(
        "div",
        { class: "panel-tools" },
        count > 0 && count < T.SLOTS.length
          ? h("button", { class: "tool", type: "button", dataset: { action: "complete" }, title: "Fill empty slots with the closest colour matches" }, icon("sparkle", 16), "Complete")
          : null,
        h("button", { class: "tool", type: "button", dataset: { action: "shuffle" }, title: count ? "Re-roll the outfit in matching colours" : "Build a random outfit that holds together" }, icon("dice", 16), count ? "Shuffle" : "Surprise me")
      ),
      h(
        "div",
        { class: "panel-actions" },
        h("a", { class: `btn btn--primary btn--block${count ? "" : " is-disabled"}`, href: `${gameKey}-outfit.html`, "aria-disabled": count ? null : "true" }, "Open outfit"),
        count ? h("button", { class: "btn btn--text", type: "button", dataset: { action: "clear" } }, "Clear all") : null
      )
    );

    renderBar(current, count);
  }

  function renderBar(current, count) {
    const thumbs = T.SLOTS.map((slot) =>
      current[slot.id]
        ? h("img", { src: T.iconUrl(gameKey, current[slot.id]), alt: "" })
        : h("span", { class: "bar-empty" })
    );
    el.bar.replaceChildren(
      h("span", { class: "bar-label" }, "Outfit", h("span", { class: "muted" }, ` ${count}/${T.SLOTS.length}`)),
      h("span", { class: "bar-thumbs" }, thumbs),
      icon("shirt")
    );
  }

  function isTouch() {
    return window.matchMedia("(hover: none)").matches;
  }

  el.panel.addEventListener("click", (event) => {
    const swatch = event.target.closest(".swatch");
    if (swatch) {
      setColour(swatch.dataset.hex);
      setSheet(false);
      scrollToTop();
      return;
    }
    if (event.target.closest("[data-action='complete']")) {
      const before = outfit.count();
      const next = T.Stylist.complete(stylistPool(), outfit.get(), state.byKey);
      if (next) {
        outfit.replace(next);
        const added = outfit.count() - before;
        T.toast(added ? `${added} ${added === 1 ? "piece" : "pieces"} added` : "Nothing to add");
        undoable(() => outfit.undo());
      }
      return;
    }
    if (event.target.closest("[data-action='shuffle']")) {
      const empty = outfit.count() === 0;
      const pool = stylistPool();
      if (!pool.length) {
        T.toast("No owned pieces yet");
        return;
      }
      outfit.replace(T.Stylist.shuffle(pool, outfit.get(), state.byKey, outfit.isLocked));
      T.toast(empty ? "A new look" : "Shuffled");
      undoable(() => outfit.undo());
      return;
    }
    if (event.target.closest("[data-action='clear']")) {
      const previous = { ...outfit.get() };
      outfit.clear();
      T.toast("Unequipped");
      undoable(() => outfit.undo());
      return;
    }
    if (event.target.closest(".is-disabled")) {
      event.preventDefault();
      return;
    }
    const slotNode = event.target.closest(".slot");
    if (!slotNode) return;
    const slot = T.SLOTS.find((entry) => entry.id === slotNode.dataset.slot);
    if (event.target.closest(".slot-remove")) {
      outfit.remove(slot.id);
      return;
    }
    const entry = outfit.get()[slot.id];
    if (entry) {
      const item = fullItem(entry);
      if (item) openItem(item, slot.id);
    } else {
      setSheet(false);
      showOnly([slot.accepts[0]]);
    }
  });

  /** With the Owned filter on, the stylist only uses owned pieces too. */
  function stylistPool() {
    return state.ownedOnly ? state.items.filter((item) => owned.has(item)) : state.items;
  }

  function undoable(undo) {
    const toastNode = document.querySelector(".toast");
    if (!toastNode) return;
    const button = h("button", { class: "toast-action", type: "button" }, "Undo");
    button.addEventListener("click", () => {
      undo();
      toastNode.classList.remove("is-visible");
    }, { once: true });
    toastNode.append(" ", button);
  }

  // Drag and drop onto slots
  el.panel.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("application/x-fashionsouls-item")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    const slotNode = event.target.closest(".slot");
    el.panel.querySelectorAll(".is-drop").forEach((node) => node !== slotNode && node.classList.remove("is-drop"));
    (slotNode || el.panel).classList.add("is-drop");
  });

  el.panel.addEventListener("dragleave", (event) => {
    if (!el.panel.contains(event.relatedTarget)) {
      el.panel.querySelectorAll(".is-drop").forEach((node) => node.classList.remove("is-drop"));
      el.panel.classList.remove("is-drop");
    }
  });

  el.panel.addEventListener("drop", (event) => {
    const id = event.dataTransfer.getData("application/x-fashionsouls-item");
    if (!id) return;
    event.preventDefault();
    el.panel.classList.remove("is-drop");
    el.panel.querySelectorAll(".is-drop").forEach((node) => node.classList.remove("is-drop"));
    const item = state.items[Number(id)];
    if (!item) return;
    const slotNode = event.target.closest(".slot");
    const slot = slotNode && T.SLOTS.find((entry) => entry.id === slotNode.dataset.slot);
    if (slot && slot.accepts.includes(item.type)) outfit.equip(item, slot.id);
    else outfit.equip(item);
  });

  // Mobile bottom sheet
  function setSheet(open) {
    document.body.classList.toggle("sheet-open", open);
    el.bar.setAttribute("aria-expanded", String(open));
  }
  el.bar.addEventListener("click", () => setSheet(!document.body.classList.contains("sheet-open")));
  el.backdrop.addEventListener("click", () => setSheet(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("sheet-open")) setSheet(false);
  });

  /* ---------------- Item dialog ---------------- */

  function pairings(item) {
    const lab = T.hexToLab(item.primaryColor);
    const best = new Map();
    state.items.forEach((candidate) => {
      if (candidate.type === item.type || candidate.id === item.id) return;
      const distance = T.itemDistance(lab, candidate, 0.35);
      const current = best.get(candidate.type);
      if (!current || distance < current.distance) best.set(candidate.type, { item: candidate, distance });
    });
    return T.TYPES.filter((type) => best.has(type)).map((type) => best.get(type).item);
  }

  let stats = null;
  T.loadStats(gameKey).then((data) => (stats = data));

  /** "Weight 6.5 · Str 12 · Dex 18 · Int 23", when the game has stats. */
  function statLine(item) {
    const stat = stats && stats.stats[item.name];
    if (!stat) return null;
    const parts = [h("span", null, h("span", { class: "stat-key" }, "Weight"), "\u2002", T.formatWeight(stat.w))];
    // Requirements in the game's order.
    const order = ["Str", "Dex", "Int", "Fai", "Arc"];
    Object.entries(stat.req || {})
      .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
      .forEach(([key, value]) => parts.push(h("span", null, h("span", { class: "stat-key" }, key), "\u2002", value)));
    return h("p", { class: "stat-line" }, parts);
  }

  function openItem(item, fromSlot) {
    const equipped = outfit.has(item);
    const colours = [item.primaryColor, ...item.secondaryColors].slice(0, 3);
    const pairs = pairings(item);

    const content = h(
      "div",
      { class: "item-dialog-inner" },
      h("button", { class: "icon-btn dialog-close", type: "button", "aria-label": "Close", onclick: () => el.dialog.close() }, icon("close")),
      h("div", { class: "item-dialog-media" }, T.hdImage(gameKey, item, { alt: item.name })),
      h(
        "div",
        { class: "item-dialog-body" },
        h("p", { class: "eyebrow" }, T.typeLabel(item.type, game)),
        h("h2", { id: "itemDialogTitle", class: "item-dialog-title" }, item.name),
        h(
          "ul",
          { class: "palette-list" },
          colours.map((hex, index) =>
            h(
              "li",
              null,
              h("button", {
                class: "palette-row",
                type: "button",
                dataset: { hex },
                onclick: () => {
                  el.dialog.close();
                  setColour(hex);
                  scrollToTop();
                },
              },
              h("span", { class: "palette-chip", style: { "--c": hex } }),
              h("span", { class: "palette-role" }, index === 0 ? "Main" : "Accent"),
              h("span", { class: "palette-hex" }, hex.toUpperCase()),
              h("span", { class: "palette-go" }, "Match", icon("drop", 14)))
            )
          )
        ),
        h(
          "div",
          { class: "dialog-actions" },
          h("button", {
            class: `btn ${equipped ? "" : "btn--primary"}`,
            type: "button",
            onclick: () => {
              el.dialog.close();
              if (equipped && fromSlot) {
                outfit.remove(fromSlot);
                return;
              }
              toggleEquip(item);
            },
          }, equipped ? "Take off" : "Try on"),
          item.link
            ? h("a", { class: "btn", href: item.link, target: "_blank", rel: "noopener noreferrer", title: `Where to find it, on ${T.wikiName(item.link)}` }, "Where to find", icon("external", 15))
            : null
        ),
        h(
          "label",
          { class: "own-toggle" },
          h("input", {
            type: "checkbox",
            checked: owned.has(item),
            onchange: (event) => {
              const now = owned.toggle(item);
              event.target.checked = now;
              T.toast(now ? `Owned: ${item.name}` : `Not owned: ${item.name}`);
            },
          }),
          h("span", { class: "own-box", "aria-hidden": "true" }),
          h("span", null, "I have this")
        ),
        statLine(item),
        item.link ? h("p", { class: "where-note" }, `Locations, drops and prices are on ${T.wikiName(item.link)}.`) : null,
        pairs.length
          ? h(
              "div",
              { class: "pairs" },
              h("p", { class: "pairs-title" }, "Goes well with"),
              h(
                "div",
                { class: "pairs-grid" },
                pairs.map((pair) =>
                  h(
                    "button",
                    {
                      class: "pair",
                      type: "button",
                      title: pair.name,
                      onclick: () => openItem(pair),
                    },
                    h("img", { src: T.iconUrl(gameKey, pair), alt: "", loading: "lazy" }),
                    h("span", null, pair.name)
                  )
                )
              )
            )
          : null
      )
    );

    el.dialog.replaceChildren(content);
    if (!el.dialog.open) el.dialog.showModal();
    el.dialog.scrollTop = 0;
  }

  el.dialog.addEventListener("click", (event) => {
    if (event.target === el.dialog) el.dialog.close();
  });

  /* ---------------- Misc ---------------- */

  function scrollToTop() {
    const top = main.getBoundingClientRect().top + window.scrollY - 8;
    if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  /* ---------------- First-visit tips ---------------- */

  const intro = document.getElementById("intro");
  if (intro && !T.store.get("intro-dismissed", false)) {
    intro.hidden = false;
    document.getElementById("introClose").addEventListener("click", () => {
      T.store.set("intro-dismissed", true);
      intro.hidden = true;
    });
  }

  /* ---------------- Boot ---------------- */

  readUrl();
  el.search.value = state.query;
  syncTune();
  setColour(state.colour, { silent: true });

  T.loadCatalog(gameKey)
    .then((items) => {
      state.items = items;
      items.forEach((item) => state.byKey.set(keyOf(item), item));
      buildChips();
      render();
      renderPanel();
      if (!previewMounted && T.Figure) {
        T.Figure.mount(preview, { gameKey, outfit, interactive: false, fit: "content" });
        previewMounted = true;
      }
      outfit.subscribe(() => {
        renderPanel();
        syncEquipped();
        if (state.sets) renderSets();
      });
      owned.subscribe(() => {
        syncOwned();
        if (state.ownedOnly || state.sets) render();
      });
      main.classList.add("is-ready");
    })
    .catch((error) => {
      console.error(error);
      el.grid.replaceChildren(
        h("div", { class: "empty" },
          h("p", { class: "empty-title" }, "The fire went out"),
          h("p", { class: "muted" }, "Couldn't load the items. Check your connection and refresh."))
      );
    });
})();
