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
    target: null, // the body part being dressed, when one is chosen
    sort: "az",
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
    sortRow: document.getElementById("sortRow"),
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
    if (!state.colour && state.sort === "match" && state.target && outfitColours().length) {
      const labs = outfitColours().map((hex) => T.hexToLab(hex));
      return list
        .map((item) => ({ item, d: Math.min(...labs.map((lab) => T.itemDistance(lab, item, 0.35))) }))
        .sort((a, b) => a.d - b.d)
        .map((entry) => entry.item);
    }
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
        h(
          "span",
          { class: "set-grid" },
          ["head", "chest", "hands", "legs"].map((type) =>
            set.pieces[type]
              ? h("img", { src: T.iconUrl(gameKey, set.pieces[type]), alt: "", loading: "lazy", decoding: "async" })
              : h("span", { class: "set-gap" })
          )
        )
      ),
      ownButton(`the whole ${set.name} set`, set.list.every((item) => owned.has(item))),
      h(
        "div",
        { class: "card-body" },
        h("p", { class: "card-name" }, set.name, h("span", { class: "set-count" }, ` · ${set.list.length} pieces`))
      )
    );
  }

  /** Update worn and owned marks on the set cards in place, without a rebuild. */
  function syncSetCards() {
    const sets = new Map(T.armourSets(state.items).map((set) => [set.key, set]));
    el.grid.querySelectorAll(".set-card").forEach((card) => {
      const set = sets.get(card.dataset.set);
      if (!set) return;
      card.classList.toggle("is-equipped", set.list.every((item) => outfit.has(item)));
      const button = card.querySelector(".card-own");
      if (button) syncOwnButton(button, set.list.every((item) => owned.has(item)));
    });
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
    el.grid.classList.add("is-sets");
    if (sets.length) fillGrid(sets, setCard, 16, 24);
    else {
      renderToken++;
      el.grid.replaceChildren(emptyState());
    }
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

  function fillGrid(list, build = prepared, first = FIRST_CHUNK, chunk = CHUNK) {
    const token = ++renderToken;
    el.grid.replaceChildren(...list.slice(0, first).map(build));
    let index = first;
    const next = () => {
      if (token !== renderToken || index >= list.length) return;
      const fragment = document.createDocumentFragment();
      list.slice(index, index + chunk).forEach((entry) => fragment.append(build(entry)));
      el.grid.append(fragment);
      index += chunk;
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

  function cardFor(item) {
    if (state.cards.has(item.id)) return state.cards.get(item.id);
    const card = h(
      "article",
      { class: "card", dataset: { id: item.id } },
      h(
        "button",
        { class: "card-media", type: "button", "aria-label": `Wear ${item.name}`, title: "Wear" },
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
      h("div", { class: "card-body" }, h("p", { class: "card-name", title: `${item.name}: details` }, item.name)),
      h(
        "button",
        { class: "card-add card-info", type: "button", "aria-label": `${item.name}: details`, title: "Details" },
        icon("more", 16)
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
    sendPreview(null);
    if (existing) {
      outfit.remove(existing[0]);
      return;
    }
    const target = T.SLOTS.find((slot) => slot.id === state.target);
    outfit.equip(item, target && target.accepts.includes(item.type) ? target.id : undefined);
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
    if (event.target.closest(".card-info, .card-name")) {
      openItem(item);
      return;
    }
    if (event.target.closest(".card-media")) toggleEquip(item);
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
    requestAnimationFrame(syncChipEdges);
    const ownedChip = el.chips.querySelector("[data-owned]");
    if (ownedChip) {
      ownedChip.classList.toggle("is-active", Boolean(state.ownedOnly));
      ownedChip.setAttribute("aria-pressed", String(Boolean(state.ownedOnly)));
    }
  }

  function syncChipEdges() {
    const row = el.chips;
    const max = row.scrollWidth - row.clientWidth;
    row.classList.toggle("has-more-start", max > 1 && row.scrollLeft > 1);
    row.classList.toggle("has-more-end", max > 1 && row.scrollLeft < max - 1);
  }
  el.chips.addEventListener("scroll", syncChipEdges, { passive: true });
  new ResizeObserver(syncChipEdges).observe(el.chips);

  el.chips.addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    if (chip.dataset.sets !== undefined) {
      state.sets = !state.sets;
      if (state.sets) state.types.clear();
      setTarget(targetFor());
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
    // Tabs pick one category; tapping the open one goes back to All.
    const again = state.types.size === 1 && state.types.has(type);
    state.types.clear();
    if (type && !again) state.types.add(type);
    setTarget(targetFor());
    syncChips();
    render();
  });

  /* ---------------- Body part ----------------
     One slot tab open means that part is being dressed: a tap puts a piece
     there, and the arrow keys flip through the pieces. */

  function targetFor() {
    if (state.sets || state.types.size !== 1) return null;
    const type = [...state.types][0];
    if (type === "weapons") return state.target === "off" ? "off" : "main";
    if (type === "shields") return state.target === "main" ? "main" : "off";
    return type;
  }

  function setTarget(slot) {
    state.target = slot;
    el.sortRow.hidden = !slot;
    if (!slot && state.sort !== "az") state.sort = "az";
    syncSort();
    document.dispatchEvent(new CustomEvent("room:target", { detail: { slot } }));
  }

  function syncSort() {
    el.sortRow.querySelectorAll("[data-sort]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.sort === state.sort)));
  }

  el.sortRow.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sort]");
    if (!button) return;
    state.sort = button.dataset.sort;
    syncSort();
    render();
  });

  function outfitColours() {
    return Object.entries(outfit.get())
      .filter(([slot]) => slot !== state.target)
      .map(([, entry]) => state.byKey.get(keyOf(entry)))
      .filter(Boolean)
      .map((item) => item.primaryColor);
  }

  document.addEventListener("room:slot", (event) => {
    const slot = T.SLOTS.find((entry) => entry.id === event.detail.slot);
    if (!slot) return;
    state.sets = false;
    state.types = new Set([slot.accepts[0]]);
    state.target = slot.id;
    setTarget(slot.id);
    syncChips();
    render();
    revealGrid();
  });

  document.addEventListener("room:details", (event) => {
    const entry = outfit.get()[event.detail.slot];
    const item = entry && state.byKey.get(keyOf(entry));
    if (item) openItem(item, event.detail.slot);
  });

  /** Bring the top of the grid into view under the stage. */
  function revealGrid() {
    const rect = el.chips.getBoundingClientRect();
    const stage = document.querySelector(".room-stage .stage-card");
    const cover = isMobile() && stage ? stage.getBoundingClientRect().bottom : document.querySelector(".site-header").offsetHeight;
    if (rect.top < cover || rect.top > window.innerHeight * 0.7) {
      window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - cover - 8), behavior: "smooth" });
    }
  }

  /* Arrow keys: wear the next or previous piece for the chosen part. */
  document.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (!state.target || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || document.querySelector("dialog[open]")) return;
    const slot = T.SLOTS.find((entry) => entry.id === state.target);
    const list = state.visible.filter((item) => slot.accepts.includes(item.type));
    if (!list.length) return;
    event.preventDefault();
    const worn = outfit.get()[slot.id];
    const at = worn ? list.findIndex((item) => keyOf(item) === keyOf(worn)) : -1;
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = list[at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length];
    sendPreview(null);
    outfit.equip(next, slot.id);
    const card = state.cards.get(next.id);
    if (card && card.isConnected) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  /* Desktop: resting the pointer on a card tries it on the figure. */
  let previewTimer = 0;
  let previewing = null;
  function sendPreview(item) {
    clearTimeout(previewTimer);
    if (!item && !previewing) return;
    previewing = item;
    let slot = null;
    if (item) {
      const target = T.SLOTS.find((entry) => entry.id === state.target);
      slot = target && target.accepts.includes(item.type) ? target.id : outfit.slotFor(item);
      if (outfit.has(item)) item = null;
    }
    document.dispatchEvent(new CustomEvent("room:preview", { detail: item ? { item, slot } : null }));
  }
  el.grid.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    const card = event.target.closest(".card:not(.set-card)");
    const item = card ? state.items[Number(card.dataset.id)] : null;
    if (item === previewing) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => sendPreview(item), item ? 90 : 160);
  });
  el.grid.addEventListener("pointerleave", () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => sendPreview(null), 120);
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
    const wornIn = fromSlot || (Object.entries(outfit.get()).find(([, entry]) => keyOf(entry) === keyOf(item)) || [])[0];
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
        outfitNav(wornIn) || h("p", { class: "eyebrow" }, T.typeLabel(item.type, game)),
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
              if (equipped && wornIn) {
                outfit.remove(wornIn);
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
        equipped && wornIn
          ? h(
              "label",
              { class: "own-toggle", title: "Shuffle leaves this piece where it is" },
              h("input", {
                type: "checkbox",
                checked: outfit.isLocked(wornIn),
                onchange: (event) => {
                  event.target.checked = outfit.toggleLock(wornIn);
                },
              }),
              h("span", { class: "own-box", "aria-hidden": "true" }),
              h("span", null, "Keep when shuffling")
            )
          : null,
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

  /** Worn pieces in slot order, for stepping through the outfit in the details window. */
  function wornSlots() {
    const current = outfit.get();
    return T.SLOTS.filter((slot) => current[slot.id] && state.byKey.get(keyOf(current[slot.id])));
  }

  function showSlot(slotId) {
    const item = state.byKey.get(keyOf(outfit.get()[slotId]));
    if (item) openItem(item, slotId);
  }

  let dialogSlot = null;
  function outfitNav(slotId) {
    dialogSlot = null;
    const slots = wornSlots();
    const at = slots.findIndex((slot) => slot.id === slotId);
    if (at < 0) return null;
    dialogSlot = slotId;
    const step = (by) => slots[(at + by + slots.length) % slots.length];
    const label = (slot) => (slot.id === "off" && game.offhand ? game.offhand : slot.label);
    return h(
      "div",
      { class: "dialog-nav" },
      h("p", { class: "eyebrow" }, `${label(slots[at])} · ${at + 1} of ${slots.length}`),
      slots.length > 1
        ? h(
            "span",
            { class: "dialog-steps" },
            h("button", { class: "icon-btn icon-btn--sm", type: "button", "aria-label": `Previous: ${label(step(-1))}`, title: `${label(step(-1))} (←)`, onclick: () => showSlot(step(-1).id) }, icon("prev", 16)),
            h("button", { class: "icon-btn icon-btn--sm", type: "button", "aria-label": `Next: ${label(step(1))}`, title: `${label(step(1))} (→)`, onclick: () => showSlot(step(1).id) }, icon("next", 16))
          )
        : null
    );
  }

  el.dialog.addEventListener("keydown", (event) => {
    if (!dialogSlot || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    if (event.target.tagName === "INPUT" && event.target.type !== "checkbox") return;
    const slots = wornSlots();
    const at = slots.findIndex((slot) => slot.id === dialogSlot);
    if (at < 0 || slots.length < 2) return;
    event.preventDefault();
    showSlot(slots[(at + (event.key === "ArrowRight" ? 1 : -1) + slots.length) % slots.length].id);
  });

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
      setTarget(targetFor());
      render();
      outfit.subscribe(() => {
        syncEquipped();
        if (state.sort === "match" && state.target) render();
        if (state.sets) syncSetCards();
      });
      owned.subscribe(() => {
        syncOwned();
        if (state.ownedOnly) render();
        else if (state.sets) syncSetCards();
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
