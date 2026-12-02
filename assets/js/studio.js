/* Fashion Souls — outfit studio: edit slots, presets, PNG export. */
(function () {
  "use strict";

  const T = window.FashionSouls;
  const { h, icon } = T;
  const main = document.querySelector("main.studio");
  if (!main) return;

  const gameKey = main.dataset.game;
  const game = T.getGame(gameKey);
  const outfit = T.createOutfitStore(gameKey);
  const presets = T.createPresetStore(gameKey);
  const owned = T.createOwnedStore(gameKey);

  const el = {
    stage: document.getElementById("stage"),
    complete: document.getElementById("toolComplete"),
    present: document.getElementById("toolPresent"),
    share: document.getElementById("shareLook"),
    ownedOnly: document.getElementById("ownedOnly"),
    shuffle: document.getElementById("toolShuffle"),
    undo: document.getElementById("toolUndo"),
    tip: document.getElementById("stageTip"),
    empty: document.getElementById("stageEmpty"),
    pieces: document.getElementById("pieceList"),
    pieceCount: document.getElementById("pieceCount"),
    ownedCount: document.getElementById("ownedCount"),
    loadPanel: document.getElementById("loadPanel"),
    loadTotal: document.getElementById("loadTotal"),
    maxLoad: document.getElementById("maxLoad"),
    loadBar: document.getElementById("loadBar"),
    loadRoll: document.getElementById("loadRoll"),
    palette: document.getElementById("boardPalette"),
    name: document.getElementById("outfitName"),
    save: document.getElementById("savePreset"),
    export: document.getElementById("exportPng"),
    exportMenu: document.getElementById("exportMenu"),
    list: document.getElementById("presetList"),
    presetCount: document.getElementById("presetCount"),
    picker: document.getElementById("pickerDialog"),
  };

  const state = { items: [], byKey: new Map(), stats: null };
  const statOf = (entry) => (state.stats && entry ? state.stats.stats[entry.name] : null);
  const keyOf = (entry) => `${entry.name}|${entry.image}`;
  const fullItem = (entry) => (entry ? state.byKey.get(keyOf(entry)) || null : null);
  const slotLabel = (slot) => slot.label;

  /* ---------------- Figure + pieces ---------------- */

  const figure = T.Figure.mount(el.stage, {
    gameKey,
    outfit,
    onSelect: (slotId) => {
      if (slotId) openPicker(slotId);
    },
    onHover: (layer, event) => {
      if (!layer) {
        el.tip.hidden = true;
        return;
      }
      const rect = el.stage.getBoundingClientRect();
      const slot = T.SLOTS.find((entry) => entry.id === layer.slot);
      el.tip.textContent = layer.empty ? `Choose ${slot.label.toLowerCase()}` : layer.name;
      el.tip.style.transform = `translate(${event.clientX - rect.left + 14}px, ${event.clientY - rect.top + 16}px)`;
      el.tip.hidden = false;
    },
  });

  function renderPieces() {
    const current = outfit.get();
    el.pieceCount.textContent = `${outfit.count()} of ${T.SLOTS.length}`;
    const worn = T.SLOTS.filter((slot) => current[slot.id]).map((slot) => fullItem(current[slot.id]) || current[slot.id]);
    const have = worn.filter((item) => owned.has(item)).length;
    el.ownedCount.textContent = worn.length ? `${have} owned` : "";
    el.pieces.replaceChildren(
      ...T.SLOTS.map((slot) => {
        const entry = current[slot.id];
        const item = fullItem(entry);
        return h(
          "li",
          { class: `slot${entry ? " is-filled" : ""}`, dataset: { slot: slot.id } },
          h(
            "button",
            { class: "slot-main", type: "button", title: entry ? `Change ${slotLabel(slot).toLowerCase()}` : `Choose ${slotLabel(slot).toLowerCase()}` },
            h("span", { class: "slot-thumb" }, entry ? h("img", { src: T.iconUrl(gameKey, entry), alt: "", draggable: "false" }) : h("span", { class: "slot-empty-mark" })),
            h(
              "span",
              { class: "slot-text" },
              h("span", { class: "slot-label" }, slotLabel(slot)),
              h("span", { class: "slot-item" }, entry ? entry.name : "Empty")
            )
          ),
          entry ? slotExtra(item || entry) : null,
          entry
            ? h(
                "span",
                { class: "slot-actions" },
                h("button", {
                  class: `slot-lock${outfit.isLocked(slot.id) ? " is-locked" : ""}`,
                  type: "button",
                  "aria-pressed": String(outfit.isLocked(slot.id)),
                  "aria-label": outfit.isLocked(slot.id) ? `Unlock ${slot.label.toLowerCase()}` : `Lock ${slot.label.toLowerCase()} when shuffling`,
                  title: outfit.isLocked(slot.id) ? "Locked: kept when shuffling" : "Lock: keep this piece when shuffling",
                }, icon(outfit.isLocked(slot.id) ? "lock" : "unlock", 15)),
                h("button", { class: "slot-remove", type: "button", "aria-label": `Remove ${entry.name}`, title: "Remove" }, icon("close", 14))
              )
            : null
        );
      })
    );

    const colours = Object.values(current)
      .map(fullItem)
      .filter(Boolean)
      .map((item) => item.primaryColor);
    el.palette.replaceChildren(
      ...(colours.length
        ? [
            h("span", { class: "board-palette-label" }, "Palette"),
            h("div", { class: "board-palette-swatches" }, colours.map((hex) => h("span", { class: "palette-chip", style: { "--c": hex }, title: hex.toUpperCase() }))),
          ]
        : [])
    );

    el.exportMenu.classList.toggle("is-disabled", outfit.count() === 0);
    el.share.disabled = outfit.count() === 0;
    el.empty.hidden = outfit.count() > 0;
    const suggestion = T.suggestName(current, state.byKey, gameKey);
    el.name.placeholder = suggestion || "Untitled outfit";
    syncNameHint();
    el.undo.disabled = !outfit.canUndo();
    const count = outfit.count();
    el.complete.disabled = count === 0 || count === T.SLOTS.length;
    el.shuffle.querySelector("span").textContent = count ? "Shuffle" : "Surprise me";
  }

  /** Second line of a filled row: owned toggle and where to find it. */
  function slotExtra(item) {
    const isOwned = owned.has(item);
    return h(
      "span",
      { class: "slot-extra" },
      h(
        "label",
        { class: "own-toggle own-toggle--sm" },
        h("input", { type: "checkbox", checked: isOwned, "aria-label": `I have ${item.name}`, onchange: () => owned.toggle(item) }),
        h("span", { class: "own-box", "aria-hidden": "true" }),
        h("span", null, "Owned")
      ),
      item.link
        ? h("a", { class: "slot-link", href: item.link, target: "_blank", rel: "noopener noreferrer", title: `Where to find it, on ${T.wikiName(item.link)}` }, "Where to find", icon("external", 12))
        : null,
      state.stats ? h("span", { class: "slot-weight", title: "Weight" }, statOf(item) ? T.formatWeight(statOf(item).w) : "–") : null
    );
  }

  /* ---------------- Weight and equip load ---------------- */

  const maxLoadKey = `${gameKey}:max-load`;

  /** Accepts "72.5", "72,5" and " 72 "; null when it isn't a usable load. */
  function parseLoad(text) {
    const value = Number(String(text).trim().replace(",", "."));
    return Number.isFinite(value) && value > 0 && value < 1000 ? value : null;
  }

  function renderLoad() {
    if (!state.stats) return;
    el.loadPanel.hidden = false;
    const worn = Object.values(outfit.get());
    let total = 0;
    let unknown = 0;
    worn.forEach((entry) => {
      const stat = statOf(entry);
      if (stat) total += stat.w;
      else unknown++;
    });
    el.loadTotal.textContent = `${T.formatWeight(total)}${unknown ? ` + ${unknown} unknown` : ""}`;

    const raw = el.maxLoad.value.trim();
    const max = parseLoad(raw);
    el.maxLoad.classList.toggle("is-invalid-quiet", Boolean(raw) && !max);
    el.loadBar.hidden = !max;
    if (!max) {
      el.loadRoll.replaceChildren(raw ? "Enter a number, like 72.5." : "Enter your max equip load to see your roll.");
      return;
    }

    const roll = T.equipRoll(total, max);
    el.loadBar.firstElementChild.style.width = `${Math.min(100, roll.ratio * 100)}%`;
    el.loadBar.dataset.roll = roll.name.toLowerCase();
    const percent = `${Math.round(roll.ratio * 100)}%`;
    el.loadRoll.replaceChildren(
      // Unknown pieces can only add weight, so the roll is a lower bound.
      h("span", { class: "load-roll-name", dataset: { roll: roll.name.toLowerCase() } }, unknown && roll.name !== "Overloaded" ? `At least ${roll.name.toLowerCase()} roll` : `${roll.name} roll`),
      h("span", { class: "load-roll-meta" }, worn.length ? `${percent} of ${T.formatWeight(max)}${unknown ? `, ${unknown} ${unknown === 1 ? "piece" : "pieces"} without data` : ""}` : "Nothing equipped yet"),
      h(
        "span",
        { class: "load-budget" },
        `Light under ${T.formatWeight(max * 0.3)} · Medium under ${T.formatWeight(max * 0.7)} · Heavy up to ${T.formatWeight(max)}`
      )
    );
  }

  el.maxLoad.value = T.store.get(maxLoadKey, "") || "";
  const onLoadInput = () => {
    T.store.set(maxLoadKey, el.maxLoad.value);
    renderLoad();
  };
  el.maxLoad.addEventListener("input", onLoadInput);
  el.maxLoad.addEventListener("change", onLoadInput);

  owned.subscribe(renderPieces);

  el.pieces.addEventListener("click", (event) => {
    const node = event.target.closest(".slot");
    if (!node) return;
    if (event.target.closest(".slot-remove")) {
      outfit.remove(node.dataset.slot);
      return;
    }
    if (event.target.closest(".slot-lock")) {
      const locked = outfit.toggleLock(node.dataset.slot);
      T.toast(locked ? "Locked" : "Unlocked");
      return;
    }
    if (event.target.closest(".slot-main")) openPicker(node.dataset.slot);
  });

  // Highlight the matching part of the figure while hovering a row.
  el.pieces.addEventListener("pointerover", (event) => {
    const node = event.target.closest(".slot.is-filled");
    figure.setHighlight(node ? node.dataset.slot : null);
  });
  el.pieces.addEventListener("pointerleave", () => figure.setHighlight(null));

  /* ---------------- Styling tools ---------------- */

  function withUndo(message) {
    T.toast(message);
    const toastNode = document.querySelector(".toast");
    const button = h("button", { class: "toast-action", type: "button" }, "Undo");
    button.addEventListener("click", () => {
      outfit.undo();
      toastNode.classList.remove("is-visible");
    }, { once: true });
    toastNode.append(" ", button);
  }

  /* Owned only: the stylist picks from pieces you've marked as owned. */
  const ownedPrefKey = `${gameKey}:stylist-owned`;
  el.ownedOnly.checked = Boolean(T.store.get(ownedPrefKey, false));
  el.ownedOnly.addEventListener("change", () => {
    T.store.set(ownedPrefKey, el.ownedOnly.checked);
    if (el.ownedOnly.checked && !owned.count()) T.toast("Mark pieces as owned first");
  });

  function stylistPool() {
    return el.ownedOnly.checked ? state.items.filter((item) => owned.has(item)) : state.items;
  }

  el.complete.addEventListener("click", () => {
    const before = outfit.count();
    const next = T.Stylist.complete(stylistPool(), outfit.get(), state.byKey);
    if (!next) return;
    outfit.replace(next);
    const added = outfit.count() - before;
    withUndo(added ? `${added} ${added === 1 ? "piece" : "pieces"} added` : "Nothing to add");
  });

  function shuffle(options = {}) {
    const empty = outfit.count() === 0;
    const pool = stylistPool();
    if (!pool.length) {
      T.toast("No owned pieces yet");
      return;
    }
    const anyLocked = T.SLOTS.some((slot) => outfit.isLocked(slot.id) && outfit.get()[slot.id]);
    outfit.replace(T.Stylist.shuffle(pool, outfit.get(), state.byKey, outfit.isLocked));
    // A new look gets a new name, unless some of it was kept.
    if (!anyLocked && el.name.value) {
      el.name.value = "";
      outfit.setName("");
      syncNameHint();
    }
    if (!options.quiet) withUndo(empty ? "A new look" : "Shuffled");
  }
  el.shuffle.addEventListener("click", () => shuffle());

  /* ---------------- Present mode ----------------
     Full screen, nothing but the figure, its name and palette: for screen
     recording. Tap (or Space) shuffles; Esc or the close button leaves.
     Layout keeps to phone safe zones (top ~12%, bottom ~22% clear). */

  let present = null;

  function presentName() {
    return el.name.value.trim() || T.suggestName(outfit.get(), state.byKey, gameKey) || "";
  }

  async function drawPresent() {
    if (!present) return;
    const token = ++present.token;
    const scene = await T.Figure.compose(gameKey, outfit.get());
    if (!present || token !== present.token) return;
    const { canvas } = present;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const hgt = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const frame = T.Figure.contentFrame(scene, 0.06);
    frame.bottom -= 0.18;
    const top = hgt * 0.22;
    const bottom = hgt * 0.8;
    T.Figure.paint(ctx, scene, { x: 0, y: top * dpr, width: canvas.width, height: (bottom - top) * dpr }, { frame, glow: false });
    present.title.textContent = presentName();
    present.game.textContent = game.title;
    present.palette.replaceChildren(...paletteOf(outfit.get()).map((hex) => h("span", { style: { "--c": hex } })));
  }

  function closePresent() {
    if (!present) return;
    present.unsubscribe();
    present.root.remove();
    document.removeEventListener("keydown", present.onKey);
    window.removeEventListener("resize", present.onResize);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.body.classList.remove("is-presenting");
    present = null;
    el.present.focus();
  }

  function openPresent() {
    if (present) return;
    const canvas = h("canvas", { class: "present-canvas" });
    const gameLabel = h("p", { class: "present-game" });
    const title = h("p", { class: "present-title" });
    const palette = h("div", { class: "present-palette", "aria-hidden": "true" });
    const touch = window.matchMedia("(hover: none)").matches;
    const hint = h("p", { class: "present-hint" }, `${outfit.count() ? "Tap to shuffle" : "Tap to begin"} · ${touch ? "swipe down to leave" : "Esc to leave"}`);
    const close = h("button", { class: "present-close", type: "button", "aria-label": "Leave present mode" }, icon("close", 20));
    const root = h("div", { class: "present", role: "dialog", "aria-modal": "true", "aria-label": "Present mode" }, canvas, h("div", { class: "present-head" }, gameLabel, title), palette, hint, close);
    document.body.append(root);
    document.body.classList.add("is-presenting");

    let idle = 0;
    const wake = () => {
      root.classList.add("is-awake");
      clearTimeout(idle);
      idle = setTimeout(() => root.classList.remove("is-awake"), 2200);
    };
    const step = () => {
      shuffle({ quiet: true });
      hint.classList.add("is-gone");
    };
    // Swipe down leaves (touch screens have no Esc, and the close button hides).
    let startY = null;
    root.addEventListener("pointerdown", (event) => (startY = event.clientY));
    root.addEventListener("click", (event) => {
      if (event.target.closest(".present-close")) {
        closePresent();
        return;
      }
      step();
    });
    root.addEventListener("pointerup", (event) => {
      if (startY !== null && event.clientY - startY > 90) {
        event.preventDefault();
        closePresent();
      }
      startY = null;
    });
    root.addEventListener("mousemove", wake);
    const onKey = (event) => {
      if (event.key === "Escape") closePresent();
      else if (event.key === " " || event.key === "Enter" || event.key.toLowerCase() === "s") {
        event.preventDefault();
        step();
      }
    };
    const onResize = () => drawPresent();
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    present = { root, canvas, title, game: gameLabel, palette, token: 0, onKey, onResize, unsubscribe: outfit.subscribe(drawPresent) };
    if (root.requestFullscreen && !window.matchMedia("(hover: none)").matches) root.requestFullscreen().catch(() => {});
    setTimeout(() => hint.classList.add("is-gone"), 2400);
    wake();
    drawPresent();
    close.focus({ preventScroll: true });
  }

  el.present.addEventListener("click", openPresent);
  el.undo.addEventListener("click", () => outfit.undo());

  document.addEventListener("keydown", (event) => {
    const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName) || el.picker.open;
    if (typing) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      if (outfit.undo()) event.preventDefault();
    } else if (!present && !event.metaKey && !event.ctrlKey && event.key.toLowerCase() === "p") {
      event.preventDefault();
      openPresent();
    } else if (!present && !event.metaKey && !event.ctrlKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      shuffle();
    }
  });

  /* ---------------- Picker ---------------- */

  /** Colours to match a slot against: the rest of the outfit, else the piece itself. */
  function referenceColours(slotId) {
    const current = outfit.get();
    const others = Object.entries(current)
      .filter(([id]) => id !== slotId)
      .map(([, entry]) => fullItem(entry))
      .filter(Boolean)
      .map((item) => item.primaryColor);
    if (others.length) return others;
    const own = fullItem(current[slotId]);
    return own ? [own.primaryColor] : [];
  }

  function openPicker(slotId) {
    const slot = T.SLOTS.find((entry) => entry.id === slotId);
    const entry = outfit.get()[slotId];
    const references = referenceColours(slotId);
    const reference = references[0] || null;
    const pool = state.items.filter((item) => slot.accepts.includes(item.type));
    let mode = reference ? "colour" : "all";
    let query = "";

    const search = h("input", {
      class: "field",
      type: "search",
      placeholder: `Search ${pool.length} pieces`,
      "aria-label": "Search items",
      autocomplete: "off",
    });
    const results = h("div", { class: "picker-grid" });
    const tabs = h(
      "div",
      { class: "segmented", role: "tablist" },
      reference
        ? h("button", { type: "button", role: "tab", dataset: { mode: "colour" } },
            h("span", { class: "tab-dots" }, references.slice(0, 4).map((hex) => h("span", { class: "colour-dot", style: { "--c": hex } }))),
            references.length > 1 || outfit.get()[slotId] === undefined ? "Matches outfit" : "Closest colour")
        : null,
      h("button", { type: "button", role: "tab", dataset: { mode: "all" } }, "A–Z")
    );

    function list() {
      const q = query.trim().toLowerCase();
      let items = pool.filter((item) => !q || item.name.toLowerCase().includes(q));
      if (mode === "colour" && reference) {
        const labs = references.map((hex) => T.hexToLab(hex));
        items = items
          .map((item) => ({ item, distance: Math.min(...labs.map((lab) => T.itemDistance(lab, item, 0.35))) }))
          .sort((a, b) => a.distance - b.distance)
          .map((e) => e.item);
      } else {
        items = [...items].sort((a, b) => a.name.localeCompare(b.name));
      }
      return items;
    }

    function draw() {
      tabs.querySelectorAll("[data-mode]").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.mode === mode)));
      const items = list();
      results.replaceChildren(
        ...(items.length
          ? items.map((item) =>
              h(
                "button",
                {
                  class: `pick${entry && keyOf(entry) === keyOf(item) ? " is-current" : ""}`,
                  type: "button",
                  dataset: { id: item.id },
                  title: item.name,
                },
                h("img", { src: T.iconUrl(gameKey, item), alt: "", loading: "lazy", decoding: "async" }),
                h("span", { class: "pick-name" }, item.name),
                h("span", { class: "pick-bar" }, [item.primaryColor, ...item.secondaryColors].slice(0, 3).map((hex) => h("span", { style: { "--c": hex } })))
              )
            )
          : [h("p", { class: "muted picker-empty" }, "No items match that search.")])
      );
    }

    tabs.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-mode]");
      if (!tab) return;
      mode = tab.dataset.mode;
      draw();
      results.scrollTop = 0;
    });
    search.addEventListener("input", () => {
      query = search.value;
      draw();
    });
    results.addEventListener("click", (event) => {
      const pick = event.target.closest(".pick");
      if (!pick) return;
      outfit.equip(state.items[Number(pick.dataset.id)], slotId);
      el.picker.close();
    });

    el.picker.replaceChildren(
      h(
        "div",
        { class: "picker-inner" },
        h(
          "div",
          { class: "picker-head" },
          h("div", null, h("p", { class: "eyebrow" }, entry ? "Replace" : "Choose"), h("h2", { id: "pickerTitle", class: "picker-title" }, slotLabel(slot))),
          h("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: () => el.picker.close() }, icon("close"))
        ),
        h("div", { class: "picker-controls" }, search, tabs),
        results,
        entry
          ? h(
              "div",
              { class: "picker-foot" },
              h("span", { class: "muted" }, "Current: ", h("strong", null, entry.name)),
              h("button", {
                class: "btn btn--text btn--danger",
                type: "button",
                onclick: () => {
                  outfit.remove(slotId);
                  el.picker.close();
                },
              }, "Remove")
            )
          : null
      )
    );
    draw();
    el.picker.showModal();
    if (!window.matchMedia("(hover: none)").matches) search.focus();
  }

  el.picker.addEventListener("click", (event) => {
    if (event.target === el.picker) el.picker.close();
  });

  /* ---------------- Name ---------------- */

  el.name.value = outfit.getName();
  function syncNameHint() {
    const hint = document.getElementById("nameHint");
    if (hint) hint.hidden = Boolean(el.name.value.trim()) || el.name.placeholder === "Untitled outfit";
  }
  el.name.addEventListener("input", () => {
    outfit.setName(el.name.value);
    syncNameHint();
  });
  el.name.addEventListener("keydown", (event) => {
    if (event.key === "Enter") el.name.blur();
  });

  /* ---------------- Presets ---------------- */

  function relativeTime(timestamp) {
    const diff = Date.now() - timestamp;
    const minute = 60000;
    const hour = 60 * minute;
    const day = 24 * hour;
    if (diff < minute) return "just now";
    if (diff < hour) return `${Math.floor(diff / minute)} min ago`;
    if (diff < day) return `${Math.floor(diff / hour)} h ago`;
    if (diff < 7 * day) return `${Math.floor(diff / day)} d ago`;
    return new Date(timestamp).toLocaleDateString();
  }

  function samePieces(a, b) {
    const norm = (o) => JSON.stringify(T.SLOTS.map((slot) => (o[slot.id] ? keyOf(o[slot.id]) : "")));
    return norm(a) === norm(b);
  }

  function renderPresets() {
    const all = presets.all();
    const current = outfit.get();
    el.presetCount.textContent = all.length ? String(all.length) : "";

    if (!all.length) {
      el.list.replaceChildren(
        h("p", { class: "panel-empty" }, "Nothing saved yet. Save a look to come back to it.")
      );
      return;
    }

    el.list.replaceChildren(
      ...all.map((preset) => {
        const active = samePieces(preset.outfit, current);
        return h(
          "article",
          { class: `preset${active ? " is-active" : ""}`, dataset: { id: preset.id } },
          h(
            "button",
            { class: "preset-main", type: "button", dataset: { action: "load" }, title: "Load this preset" },
            h("span", { class: "preset-thumbs" },
              T.SLOTS.map((slot) =>
                preset.outfit[slot.id]
                  ? h("img", { src: T.iconUrl(gameKey, preset.outfit[slot.id]), alt: "", loading: "lazy" })
                  : h("span", { class: "bar-empty" })
              )),
            h("span", { class: "preset-text" },
              h("span", { class: "preset-name" }, preset.name),
              h("span", { class: "preset-meta muted" }, active ? "Loaded" : relativeTime(preset.updated)))
          ),
          h(
            "div",
            { class: "preset-actions" },
            h("button", { class: "icon-btn icon-btn--sm", type: "button", dataset: { action: "update" }, title: "Overwrite with current outfit", "aria-label": `Overwrite ${preset.name} with current outfit` }, icon("save", 16)),
            h("button", { class: "icon-btn icon-btn--sm", type: "button", dataset: { action: "delete" }, title: "Delete preset", "aria-label": `Delete ${preset.name}` }, icon("trash", 16))
          )
        );
      })
    );
  }

  el.list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    const node = event.target.closest(".preset");
    if (!button || !node) return;
    const preset = presets.all().find((entry) => entry.id === node.dataset.id);
    if (!preset) return;

    if (button.dataset.action === "load") {
      outfit.replace(preset.outfit);
      outfit.setName(preset.name);
      el.name.value = preset.name;
      syncNameHint();
      T.toast(preset.name);
    } else if (button.dataset.action === "update") {
      presets.update(preset.id, { outfit: outfit.get(), name: el.name.value.trim() || preset.name });
      T.toast(`Saved: ${preset.name}`);
      renderPresets();
    } else if (button.dataset.action === "delete") {
      const snapshot = { ...preset };
      presets.remove(preset.id);
      renderPresets();
      T.toast(`Forgotten: ${preset.name}`);
      const toastNode = document.querySelector(".toast");
      const undo = h("button", { class: "toast-action", type: "button" }, "Undo");
      undo.addEventListener("click", () => {
        const restored = presets.add(snapshot.name, snapshot.outfit);
        presets.update(restored.id, {});
        renderPresets();
        toastNode.classList.remove("is-visible");
      }, { once: true });
      toastNode.append(" ", undo);
    }
  });

  el.save.addEventListener("click", () => {
    if (!outfit.count()) {
      T.toast("Equip something first");
      return;
    }
    const name = el.name.value.trim() || T.suggestName(outfit.get(), state.byKey, gameKey);
    const existing = name && presets.all().find((preset) => preset.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      presets.update(existing.id, { outfit: outfit.get() });
      T.toast(`Saved: ${existing.name}`);
    } else {
      const preset = presets.add(name, outfit.get());
      if (!el.name.value.trim()) {
        el.name.value = preset.name;
        outfit.setName(preset.name);
        syncNameHint();
      }
      T.toast(`Saved: ${preset.name}`);
    }
    renderPresets();
  });

  /* ---------------- Export ---------------- */

  const MARK_OUTLINE = new Path2D("M16 3.2 27 6.9v8.3c0 6.9-4.6 11.6-11 13.9C9.6 26.8 5 22.1 5 15.2V6.9z");
  const MARK_FILL = new Path2D("M2 2 30 30 30 2Z");

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth, maxLines) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      let last = kept[maxLines - 1];
      while (ctx.measureText(`${last}…`).width > maxWidth && last.length) last = last.slice(0, -1);
      kept[maxLines - 1] = `${last}…`;
      return kept;
    }
    return lines;
  }

  function tracked(ctx, text, x, y, spacing) {
    if ("letterSpacing" in ctx) {
      ctx.letterSpacing = `${spacing}px`;
      ctx.fillText(text, x, y);
      ctx.letterSpacing = "0px";
    } else {
      ctx.fillText(text, x, y);
    }
  }

  function drawMark(ctx, x, y, size, colour) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 32, size / 32);
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.8;
    ctx.save();
    ctx.clip(MARK_OUTLINE);
    ctx.fill(MARK_FILL);
    ctx.restore();
    ctx.stroke(MARK_OUTLINE);
    ctx.restore();
  }

  function paletteOf(current) {
    return Object.values(current).map(fullItem).filter(Boolean).map((item) => item.primaryColor);
  }

  /**
   * Render the outfit as an image.
   *   post:  1080×1350 (4:5) lookbook card with the piece list.
   *   story: 1080×1920 (9:16) for TikTok, Reels and Stories. Everything that
   *          matters sits inside the platforms' safe zone: clear of the top
   *          160px (tabs), the right 140px (buttons) and the bottom 25%
   *          (caption, music, comments), which only gets the floor light.
   */
  async function renderCard(format = "post") {
    const colours = T.Figure.themeColours();
    const serif = '"Cormorant Garamond", Georgia, serif';
    const sans = '"EB Garamond", Georgia, serif';
    const caps = '"Cormorant SC", Georgia, serif';
    await Promise.all([
      document.fonts.load(`500 72px ${serif}`),
      document.fonts.load(`400 20px ${sans}`),
      document.fonts.load(`600 16px ${caps}`),
    ]).catch(() => {});

    const current = outfit.get();
    const scene = await T.Figure.compose(gameKey, current);
    const title = el.name.value.trim() || T.suggestName(current, state.byKey, gameKey) || "Untitled outfit";
    const story = format === "story";
    const W = 1080;
    const H = story ? 1920 : 1350;
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = colours.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "alphabetic";

    const frame = T.Figure.contentFrame(scene);
    frame.bottom -= 0.16;
    const palette = paletteOf(current);

    if (story) {
      const left = 80;
      const right = W - 160;
      ctx.fillStyle = colours.muted;
      ctx.font = `600 30px ${caps}`;
      tracked(ctx, game.title, left, 236, 1.5);
      ctx.fillStyle = colours.text;
      ctx.font = `500 96px ${serif}`;
      wrapText(ctx, title, right - left, 2).forEach((line, i) => ctx.fillText(line, left - 3, 336 + i * 100));
      const titleLines = Math.min(2, wrapText(ctx, title, right - left, 2).length);
      const figureTop = 380 + titleLines * 100;
      T.Figure.paint(ctx, scene, { x: 40, y: figureTop, width: W - 180, height: 1360 - figureTop }, { colours, mannequin: true, glow: false, frame });
      // Palette lozenges, then the mark: still above the bottom quarter.
      const size = 34;
      palette.forEach((hex, i) => {
        ctx.save();
        ctx.translate(left + 24 + i * 62, 1392);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = hex;
        ctx.fillRect(-size / 2, -size / 2, size, size);
        ctx.restore();
      });
      drawMark(ctx, left, 1424, 30, colours.muted);
      ctx.fillStyle = colours.muted;
      ctx.font = `500 34px ${serif}`;
      ctx.fillText(T.BRAND.name, left + 44, 1451);
      return { canvas, title };
    }

    const pad = 64;
    ctx.fillStyle = colours.muted;
    ctx.font = `600 20px ${caps}`;
    tracked(ctx, game.title, pad, pad + 14, 1.2);
    ctx.fillStyle = colours.text;
    ctx.font = `500 70px ${serif}`;
    ctx.fillText(wrapText(ctx, title, W - pad * 2, 1)[0], pad - 2, pad + 88);

    T.Figure.paint(ctx, scene, { x: 0, y: 150, width: W, height: 880 }, { colours, mannequin: true, glow: false, frame });

    const colW = (W - pad * 2) / 3;
    T.SLOTS.forEach((slot, index) => {
      const x = pad + (index % 3) * colW;
      const y = 1048 + Math.floor(index / 3) * 74;
      const entry = current[slot.id];
      ctx.fillStyle = colours.muted;
      ctx.font = `600 16px ${caps}`;
      tracked(ctx, slot.label, x, y, 0.8);
      ctx.font = `400 19px ${sans}`;
      ctx.fillStyle = entry ? colours.text : colours.muted;
      ctx.fillText(wrapText(ctx, entry ? entry.name : "—", colW - 24, 1)[0], x, y + 24);
      const item = fullItem(entry);
      if (item) {
        const swatches = [item.primaryColor, ...item.secondaryColors].slice(0, 3);
        const barW = 96;
        let sx = x;
        swatches.forEach((hex, i) => {
          const segW = barW * (i === 0 ? 0.46 : 0.27);
          ctx.fillStyle = hex;
          ctx.fillRect(sx, y + 36, segW - 1, 5);
          sx += segW;
        });
      }
    });

    const paletteY = 1196;
    if (palette.length) {
      const chipW = Math.min(132, (W - pad * 2 - (palette.length - 1) * 10) / palette.length);
      palette.forEach((hex, i) => {
        const cx = pad + i * (chipW + 10);
        roundRect(ctx, cx, paletteY, chipW, 34, 2);
        ctx.fillStyle = hex;
        ctx.fill();
        if (chipW >= 70) {
          ctx.fillStyle = T.inkFor(hex);
          ctx.font = `500 12px ${sans}`;
          ctx.fillText(hex.toUpperCase(), cx + 11, paletteY + 22);
        }
      });
    }

    const footerY = H - pad + 8;
    drawMark(ctx, pad, footerY - 21, 23, colours.text);
    ctx.fillStyle = colours.text;
    ctx.font = `500 24px ${serif}`;
    ctx.fillText(T.BRAND.name, pad + 30, footerY);
    return { canvas, title };
  }

  /** On phones, hand the image to the share sheet; otherwise download it. */
  async function deliver(blob, filename, title) {
    const file = new File([blob], filename, { type: "image/png" });
    const touch = window.matchMedia("(hover: none)").matches;
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title });
        return "shared";
      } catch (error) {
        if (error && error.name === "AbortError") return "cancelled";
      }
    }
    const url = URL.createObjectURL(blob);
    const link = h("a", { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "saved";
  }

  async function exportImage(format) {
    if (!outfit.count()) return;
    el.exportMenu.removeAttribute("open");
    el.export.classList.add("is-busy");
    try {
      const { canvas, title } = await renderCard(format);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "outfit";
      const result = await deliver(blob, `${slug}-${gameKey}-${format}.png`, title);
      if (result === "saved") T.toast("Image saved");
    } catch (error) {
      console.error(error);
      T.toast("Export failed. Try again.");
    } finally {
      el.export.classList.remove("is-busy");
    }
  }

  el.exportMenu.addEventListener("click", (event) => {
    const option = event.target.closest("[data-format]");
    if (option) exportImage(option.dataset.format);
  });

  el.share.addEventListener("click", async () => {
    if (!outfit.count()) {
      T.toast("Equip something first");
      return;
    }
    const name = el.name.value.trim() || T.suggestName(outfit.get(), state.byKey, gameKey);
    const result = await T.shareLink(T.shareUrl(gameKey, outfit.get(), name), name);
    if (result === "copied") T.toast("Link copied");
  });
  window.__studio = { renderCard, figure };

  /* ---------------- Boot ---------------- */

  T.loadCatalog(gameKey)
    .then((items) => {
      state.items = items;
      items.forEach((item) => state.byKey.set(keyOf(item), item));
      const shared = T.readSharedLook(items);
      if (shared) {
        history.replaceState(null, "", location.pathname);
        if (Object.keys(shared.outfit).length) {
          const hadOwn = outfit.count() > 0;
          outfit.replace(shared.outfit);
          outfit.setName(shared.name);
          el.name.value = shared.name;
          const note = shared.missing ? ` (${shared.missing} not found)` : "";
          if (hadOwn) withUndo(`Shared look${note}`);
          else T.toast(`Shared look${note}`);
        } else {
          T.toast("Couldn't read that look");
        }
      }
      renderPieces();
      renderPresets();
      outfit.subscribe(() => {
        renderPieces();
        renderPresets();
        renderLoad();
      });
      T.loadStats(gameKey).then((stats) => {
        state.stats = stats;
        renderPieces();
        renderLoad();
      });
    })
    .catch((error) => {
      console.error(error);
      T.toast("Couldn't load items. Refresh to try again.");
    });
})();
