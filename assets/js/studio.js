/* Fashion Souls — dressing room stage: the figure, body parts, styling tools,
   saved looks, share and export. The wardrobe grid beside it is browse.js;
   the two share one outfit store and talk through "room:" events. */
(function () {
  "use strict";

  const T = window.FashionSouls;
  const { h, icon } = T;
  const main = document.querySelector("main.room");
  if (!main) return;

  const gameKey = main.dataset.game;
  const game = T.getGame(gameKey);
  const outfit = T.createOutfitStore(gameKey);
  const presets = T.createPresetStore(gameKey);
  const owned = T.createOwnedStore(gameKey);

  const el = {
    stage: document.getElementById("stage"),
    rail: document.getElementById("slotRail"),
    complete: document.getElementById("toolComplete"),
    present: [...document.querySelectorAll("[data-present]")],
    share: document.getElementById("shareLook"),
    ownedOnly: [...document.querySelectorAll("[data-owned-only]")],
    shuffle: document.getElementById("toolShuffle"),
    undo: document.getElementById("toolUndo"),
    more: document.getElementById("toolMore"),
    details: document.getElementById("roomDetails"),
    detailsClose: document.getElementById("detailsClose"),
    backdrop: document.getElementById("sheetBackdrop"),
    clearAll: document.getElementById("clearAll"),
    tip: document.getElementById("stageTip"),
    empty: document.getElementById("stageEmpty"),
    loadPanel: document.getElementById("loadPanel"),
    loadTotal: document.getElementById("loadTotal"),
    maxLoad: document.getElementById("maxLoad"),
    loadBar: document.getElementById("loadBar"),
    loadRoll: document.getElementById("loadRoll"),
    name: document.getElementById("outfitName"),
    save: document.getElementById("savePreset"),
    export: document.getElementById("exportPng"),
    exportMenu: document.getElementById("exportMenu"),
    list: document.getElementById("presetList"),
    presetCount: document.getElementById("presetCount"),
  };

  const state = { items: [], byKey: new Map(), stats: null, target: null, preview: null };
  const statOf = (entry) => (state.stats && entry ? state.stats.stats[entry.name] : null);
  const keyOf = (entry) => `${entry.name}|${entry.image}`;
  const slotLabel = (slot) => slot.label;
  const emit = (type, detail) => document.dispatchEvent(new CustomEvent(type, { detail }));

  /* ---------------- Figure ----------------
     The figure shows the outfit, or the outfit with a hovered piece tried on. */

  const viewListeners = new Set();
  const view = {
    get() {
      const current = outfit.get();
      const p = state.preview;
      if (!p) return current;
      return { ...current, [p.slot]: { name: p.item.name, image: p.item.image, type: p.item.type } };
    },
    subscribe(fn) {
      viewListeners.add(fn);
      return () => viewListeners.delete(fn);
    },
  };
  const refreshView = () => viewListeners.forEach((fn) => fn(view.get()));
  outfit.subscribe(refreshView);

  document.addEventListener("room:preview", (event) => {
    const next = event.detail && event.detail.item ? event.detail : null;
    if (!next && !state.preview) return;
    if (next && state.preview && keyOf(next.item) === keyOf(state.preview.item) && next.slot === state.preview.slot) return;
    state.preview = next;
    refreshView();
  });

  const figure = T.Figure.mount(el.stage, {
    gameKey,
    outfit: view,
    onSelect: (slotId) => {
      if (slotId) pickSlot(slotId);
    },
    onHover: (layer, event) => {
      if (!layer) {
        el.tip.hidden = true;
        return;
      }
      const rect = el.stage.getBoundingClientRect();
      const slot = T.SLOTS.find((entry) => entry.id === layer.slot);
      el.tip.textContent = layer.empty ? slot.label : layer.name;
      el.tip.style.transform = `translate(${event.clientX - rect.left + 14}px, ${event.clientY - rect.top + 16}px)`;
      el.tip.hidden = false;
    },
  });

  /* ---------------- Body parts ----------------
     Choosing a part shows its pieces in the wardrobe; choosing it again opens what's worn there. */

  /* A worn part opens its piece's details in one tap, and the grid behind
     switches to that part so a replacement is one tap away after closing. */
  function pickSlot(slotId) {
    emit("room:slot", { slot: slotId });
    if (outfit.get()[slotId]) emit("room:details", { slot: slotId });
  }

  document.addEventListener("room:target", (event) => {
    state.target = event.detail ? event.detail.slot : null;
    renderRail();
  });

  function renderRail() {
    const current = outfit.get();
    el.rail.replaceChildren(
      ...T.SLOTS.map((slot) => {
        const entry = current[slot.id];
        const locked = entry && outfit.isLocked(slot.id);
        return h(
          "li",
          { class: `rail-slot${entry ? " is-filled" : ""}${state.target === slot.id ? " is-target" : ""}`, dataset: { slot: slot.id } },
          h(
            "button",
            {
              class: "rail-button",
              type: "button",
              "aria-pressed": String(state.target === slot.id),
              "aria-label": entry ? `${slotLabel(slot)}: ${entry.name}, details` : `${slotLabel(slot)}: choose a piece`,
              title: entry ? `${slotLabel(slot)}: ${entry.name}` : slotLabel(slot),
            },
            entry ? h("img", { src: T.iconUrl(gameKey, entry), alt: "", draggable: "false" }) : h("span", { class: "rail-empty" }, slot.id === "main" ? "Main" : slot.id === "off" ? "Off" : slotLabel(slot)),
            locked ? h("span", { class: "rail-lock", "aria-hidden": "true" }, icon("lock", 11)) : null
          )
        );
      })
    );
  }

  el.rail.addEventListener("click", (event) => {
    const node = event.target.closest(".rail-slot");
    if (node) pickSlot(node.dataset.slot);
  });
  el.rail.addEventListener("pointerover", (event) => {
    const node = event.target.closest(".rail-slot.is-filled");
    figure.setHighlight(node ? node.dataset.slot : null);
  });
  el.rail.addEventListener("pointerleave", () => figure.setHighlight(null));

  function renderState() {
    const current = outfit.get();
    const count = outfit.count();
    renderRail();
    el.exportMenu.classList.toggle("is-disabled", count === 0);
    el.share.disabled = count === 0;
    el.clearAll.disabled = count === 0;
    el.empty.hidden = count > 0;
    el.name.placeholder = T.suggestName(current, state.byKey, gameKey) || "Untitled outfit";
    el.undo.disabled = !outfit.canUndo();
    el.complete.disabled = count === 0 || count === T.SLOTS.length;
    el.shuffle.querySelector("span").textContent = count ? "Shuffle" : "Surprise me";
  }

  /* ---------------- Phones: the details fold into a sheet ---------------- */

  function setSheet(open) {
    document.body.classList.toggle("sheet-open", open);
    el.more.setAttribute("aria-expanded", String(open));
  }
  el.more.addEventListener("click", () => setSheet(!document.body.classList.contains("sheet-open")));
  el.detailsClose.addEventListener("click", () => setSheet(false));
  el.backdrop.addEventListener("click", () => setSheet(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("sheet-open")) setSheet(false);
  });

  el.clearAll.addEventListener("click", () => {
    outfit.clear();
    withUndo("Unequipped");
  });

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
  const ownedOnly = () => Boolean(T.store.get(ownedPrefKey, false));
  el.ownedOnly.forEach((box) => {
    box.checked = ownedOnly();
    box.addEventListener("change", () => {
      T.store.set(ownedPrefKey, box.checked);
      el.ownedOnly.forEach((other) => (other.checked = box.checked));
      if (box.checked && !owned.count()) T.toast("Mark pieces as owned first");
    });
  });

  function stylistPool() {
    return ownedOnly() ? state.items.filter((item) => owned.has(item)) : state.items;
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
     Full screen, nothing but the figure and its name: for screen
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
  }

  function closePresent() {
    if (!present) return;
    present.unsubscribe();
    present.root.remove();
    document.removeEventListener("keydown", present.onKey);
    window.removeEventListener("resize", present.onResize);
    document.removeEventListener("fullscreenchange", present.onFull);
    document.removeEventListener("webkitfullscreenchange", present.onFull);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.();
    document.body.classList.remove("is-presenting");
    present = null;
  }

  function openPresent() {
    if (present) return;
    const canvas = h("canvas", { class: "present-canvas" });
    const gameLabel = h("p", { class: "present-game" });
    const title = h("p", { class: "present-title" });
    const touch = window.matchMedia("(hover: none)").matches;
    const hint = h("p", { class: "present-hint" }, `${outfit.count() ? "Tap to shuffle" : "Tap to begin"} · ${touch ? "swipe down to leave" : "Esc to leave"}`);
    const close = h("button", { class: "present-close", type: "button", "aria-label": "Leave present mode" }, icon("close", 20));
    const root = h("div", { class: "present", role: "dialog", "aria-modal": "true", "aria-label": "Present mode" }, canvas, h("div", { class: "present-head" }, gameLabel, title), hint, close);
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
    // Safari swallows Esc to leave full screen, so leaving full screen leaves present mode too.
    let wasFull = false;
    const onFull = () => {
      const full = document.fullscreenElement || document.webkitFullscreenElement;
      if (full) wasFull = true;
      else if (wasFull) closePresent();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onFull);
    document.addEventListener("webkitfullscreenchange", onFull);
    present = { root, canvas, title, game: gameLabel, token: 0, onKey, onResize, onFull, unsubscribe: outfit.subscribe(drawPresent) };
    if (!window.matchMedia("(hover: none)").matches) {
      if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
      else root.webkitRequestFullscreen?.();
    }
    setTimeout(() => hint.classList.add("is-gone"), 2400);
    wake();
    drawPresent();
    close.focus({ preventScroll: true });
  }

  el.present.forEach((button) => button.addEventListener("click", () => {
    setSheet(false);
    openPresent();
  }));
  el.undo.addEventListener("click", () => outfit.undo());

  document.addEventListener("keydown", (event) => {
    const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName) || Boolean(document.querySelector("dialog[open]"));
    if (typing) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      if (outfit.undo()) event.preventDefault();
    } else if (event.altKey) {
      return;
    } else if (!present && !event.metaKey && !event.ctrlKey && event.key.toLowerCase() === "p") {
      event.preventDefault();
      openPresent();
    } else if (!present && !event.metaKey && !event.ctrlKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      shuffle();
    }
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
    const caps = sans;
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
      // The mark: still above the bottom quarter.
      drawMark(ctx, left, 1396, 30, colours.muted);
      ctx.fillStyle = colours.muted;
      ctx.font = `500 34px ${serif}`;
      ctx.fillText(T.BRAND.name, left + 44, 1423);
      return { canvas, title };
    }

    const pad = 64;
    ctx.fillStyle = colours.muted;
    ctx.font = `600 20px ${caps}`;
    tracked(ctx, game.title, pad, pad + 14, 1.2);
    ctx.fillStyle = colours.text;
    ctx.font = `500 70px ${serif}`;
    ctx.fillText(wrapText(ctx, title, W - pad * 2, 1)[0], pad - 2, pad + 88);

    T.Figure.paint(ctx, scene, { x: 0, y: 150, width: W, height: 940 }, { colours, mannequin: true, glow: false, frame });

    const colW = (W - pad * 2) / 3;
    T.SLOTS.forEach((slot, index) => {
      const x = pad + (index % 3) * colW;
      const y = 1124 + Math.floor(index / 3) * 64;
      const entry = current[slot.id];
      ctx.fillStyle = colours.muted;
      ctx.font = `600 16px ${caps}`;
      tracked(ctx, slot.label, x, y, 0.8);
      ctx.font = `400 19px ${sans}`;
      ctx.fillStyle = entry ? colours.text : colours.muted;
      ctx.fillText(wrapText(ctx, entry ? entry.name : "—", colW - 24, 1)[0], x, y + 24);
    });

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
      renderState();
      renderPresets();
      outfit.subscribe(() => {
        renderState();
        renderPresets();
        renderLoad();
      });
      T.loadStats(gameKey).then((stats) => {
        state.stats = stats;
        renderState();
        renderLoad();
      });
    })
    .catch((error) => {
      console.error(error);
      T.toast("Couldn't load items. Refresh to try again.");
    });
})();
