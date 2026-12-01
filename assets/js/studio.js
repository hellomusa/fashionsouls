/* Tincture — outfit studio: edit slots, presets, PNG export. */
(function () {
  "use strict";

  const T = window.Tincture;
  const { h, icon } = T;
  const main = document.querySelector("main.studio");
  if (!main) return;

  const gameKey = main.dataset.game;
  const game = T.getGame(gameKey);
  const outfit = T.createOutfitStore(gameKey);
  const presets = T.createPresetStore(gameKey);

  const el = {
    board: document.getElementById("board"),
    palette: document.getElementById("boardPalette"),
    name: document.getElementById("outfitName"),
    save: document.getElementById("savePreset"),
    export: document.getElementById("exportPng"),
    list: document.getElementById("presetList"),
    presetCount: document.getElementById("presetCount"),
    picker: document.getElementById("pickerDialog"),
  };

  const state = { items: [], byKey: new Map() };
  const keyOf = (entry) => `${entry.name}|${entry.image}`;
  const fullItem = (entry) => (entry ? state.byKey.get(keyOf(entry)) || null : null);
  const slotLabel = (slot) => slot.label;

  /* ---------------- Board ---------------- */

  function renderBoard() {
    const current = outfit.get();
    el.board.replaceChildren(
      ...T.SLOTS.map((slot) => {
        const entry = current[slot.id];
        const item = fullItem(entry);
        if (!entry) {
          return h(
            "button",
            { class: "board-slot is-empty", type: "button", dataset: { slot: slot.id }, "aria-label": `Choose ${slotLabel(slot).toLowerCase()}` },
            h("span", { class: "board-label" }, slotLabel(slot)),
            h("span", { class: "board-add" }, icon("plus", 22)),
            h("span", { class: "board-name muted" }, "Empty")
          );
        }
        const colours = item ? [item.primaryColor, ...item.secondaryColors].slice(0, 3) : [];
        return h(
          "button",
          { class: "board-slot", type: "button", dataset: { slot: slot.id }, "aria-label": `${slotLabel(slot)}: ${entry.name}. Change` },
          h("span", { class: "board-label" }, slotLabel(slot)),
          h("span", { class: "board-media" }, h("img", { src: T.iconUrl(gameKey, entry), alt: "", draggable: "false" })),
          h("span", { class: "board-name" }, entry.name),
          colours.length
            ? h("span", { class: "board-bar" }, colours.map((hex) => h("span", { style: { "--c": hex } })))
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
        : [h("span", { class: "muted" }, "Add pieces to see the outfit's palette.")])
    );

    el.export.disabled = outfit.count() === 0;
  }

  el.board.addEventListener("click", (event) => {
    const button = event.target.closest(".board-slot");
    if (button) openPicker(button.dataset.slot);
  });

  /* ---------------- Picker ---------------- */

  function referenceColour(slotId) {
    const current = outfit.get();
    const own = fullItem(current[slotId]);
    if (own) return own.primaryColor;
    const order = ["chest", "legs", "head", "hands", "main", "off"];
    for (const id of order) {
      const item = fullItem(current[id]);
      if (item) return item.primaryColor;
    }
    return null;
  }

  function openPicker(slotId) {
    const slot = T.SLOTS.find((entry) => entry.id === slotId);
    const entry = outfit.get()[slotId];
    const reference = referenceColour(slotId);
    const pool = state.items.filter((item) => slot.accepts.includes(item.type));
    let mode = reference ? "colour" : "all";
    let query = "";

    const search = h("input", {
      class: "field",
      type: "search",
      placeholder: `Search ${pool.length} items`,
      "aria-label": "Search items",
      autocomplete: "off",
    });
    const results = h("div", { class: "picker-grid" });
    const tabs = h(
      "div",
      { class: "segmented", role: "tablist" },
      reference
        ? h("button", { type: "button", role: "tab", dataset: { mode: "colour" } }, h("span", { class: "colour-dot", style: { "--c": reference } }), "Closest colour")
        : null,
      h("button", { type: "button", role: "tab", dataset: { mode: "all" } }, "A–Z")
    );

    function list() {
      const q = query.trim().toLowerCase();
      let items = pool.filter((item) => !q || item.name.toLowerCase().includes(q));
      if (mode === "colour" && reference) {
        const lab = T.hexToLab(reference);
        items = items
          .map((item) => ({ item, distance: T.itemDistance(lab, item, 0.35) }))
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
  el.name.addEventListener("input", () => outfit.setName(el.name.value));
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
        h("div", { class: "preset-empty" },
          h("p", null, "No presets yet."),
          h("p", { class: "muted" }, "Save the current outfit to keep it and come back to it later."))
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
      T.toast(`Loaded “${preset.name}”`);
    } else if (button.dataset.action === "update") {
      presets.update(preset.id, { outfit: outfit.get(), name: el.name.value.trim() || preset.name });
      T.toast(`Updated “${preset.name}”`);
      renderPresets();
    } else if (button.dataset.action === "delete") {
      const snapshot = { ...preset };
      presets.remove(preset.id);
      renderPresets();
      T.toast(`Deleted “${preset.name}”`);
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
      T.toast("Add some pieces first");
      return;
    }
    const name = el.name.value.trim();
    const existing = name && presets.all().find((preset) => preset.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      presets.update(existing.id, { outfit: outfit.get() });
      T.toast(`Updated “${existing.name}”`);
    } else {
      const preset = presets.add(name, outfit.get());
      if (!name) {
        el.name.value = preset.name;
        outfit.setName(preset.name);
      }
      T.toast(`Saved “${preset.name}”`);
    }
    renderPresets();
  });

  /* ---------------- Export ---------------- */

  const MARK_OUTLINE = new Path2D("M16 3.2 27 6.9v8.3c0 6.9-4.6 11.6-11 13.9C9.6 26.8 5 22.1 5 15.2V6.9z");
  const MARK_FILL = new Path2D("M2 2 30 30 30 2Z");

  function loadImage(src) {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = src;
    });
  }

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

  async function exportImage() {
    if (!outfit.count()) return;
    el.export.disabled = true;
    const label = el.export.textContent;
    el.export.textContent = "Rendering…";

    try {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      const theme = {
        bg: v("--bg"),
        surface: v("--surface"),
        tile: v("--tile"),
        line: v("--line-strong"),
        text: v("--text"),
        muted: v("--muted"),
        accent: v("--accent"),
      };
      const serif = '"Cormorant Garamond", Georgia, serif';
      const sans = 'Inter, "Helvetica Neue", Arial, sans-serif';
      await Promise.all([
        document.fonts.load(`600 72px ${serif}`),
        document.fonts.load(`500 20px ${sans}`),
        document.fonts.load(`600 14px ${sans}`),
      ]).catch(() => {});

      const current = outfit.get();
      const images = await Promise.all(T.SLOTS.map((slot) => (current[slot.id] ? loadImage(T.iconUrl(gameKey, current[slot.id])) : null)));

      const W = 1080;
      const pad = 72;
      const gap = 24;
      const cols = 3;
      const cellW = (W - pad * 2 - gap * (cols - 1)) / cols;
      const cellH = 372;
      const headerH = 168;
      const boardY = pad + headerH;
      const boardH = cellH * 2 + gap;
      const paletteY = boardY + boardH + 40;
      const paletteH = 56;
      const footerY = paletteY + paletteH + 56;
      const H = footerY + 40 + pad - 16;
      const scale = 2;

      const canvas = document.createElement("canvas");
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);

      // Background
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, W, H);

      // Header
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = theme.muted;
      ctx.font = `600 15px ${sans}`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
      ctx.fillText(game.title.toUpperCase(), pad, pad + 18);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

      ctx.fillStyle = theme.text;
      ctx.font = `600 76px ${serif}`;
      const title = el.name.value.trim() || "Untitled outfit";
      const titleLines = wrapText(ctx, title, W - pad * 2, 1);
      ctx.fillText(titleLines[0], pad - 2, pad + 104);

      // Cards
      T.SLOTS.forEach((slot, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        const x = pad + col * (cellW + gap);
        const y = boardY + row * (cellH + gap);
        const entry = current[slot.id];
        const item = fullItem(entry);

        roundRect(ctx, x, y, cellW, cellH, 18);
        ctx.fillStyle = entry ? theme.surface : theme.bg;
        ctx.fill();
        ctx.strokeStyle = theme.line;
        ctx.lineWidth = 1;
        if (!entry) ctx.setLineDash([6, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = theme.muted;
        ctx.font = `600 13px ${sans}`;
        if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
        ctx.fillText(slot.label.toUpperCase(), x + 22, y + 36);
        if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

        if (!entry) {
          ctx.fillStyle = theme.muted;
          ctx.font = `400 18px ${sans}`;
          ctx.textAlign = "center";
          ctx.fillText("—", x + cellW / 2, y + cellH / 2 + 6);
          ctx.textAlign = "left";
          return;
        }

        const imageSize = 210;
        const image = images[index];
        if (image) {
          ctx.drawImage(image, x + (cellW - imageSize) / 2, y + 52, imageSize, imageSize);
        }

        ctx.fillStyle = theme.text;
        ctx.font = `500 19px ${sans}`;
        ctx.textAlign = "center";
        const lines = wrapText(ctx, entry.name, cellW - 40, 2);
        const nameY = y + 296 - (lines.length - 1) * 12;
        lines.forEach((line, i) => ctx.fillText(line, x + cellW / 2, nameY + i * 25));
        ctx.textAlign = "left";

        if (item) {
          const colours = [item.primaryColor, ...item.secondaryColors].slice(0, 3);
          const barW = cellW - 44;
          const barX = x + 22;
          const barY = y + cellH - 26;
          ctx.save();
          roundRect(ctx, barX, barY, barW, 8, 4);
          ctx.clip();
          colours.forEach((hex, i) => {
            ctx.fillStyle = hex;
            ctx.fillRect(barX + (barW / colours.length) * i, barY, barW / colours.length + 1, 8);
          });
          ctx.restore();
        }
      });

      // Palette strip
      const colours = Object.values(current).map(fullItem).filter(Boolean).map((item) => item.primaryColor);
      if (colours.length) {
        ctx.fillStyle = theme.muted;
        ctx.font = `600 13px ${sans}`;
        if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
        ctx.fillText("PALETTE", pad, paletteY + 34);
        if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
        const startX = pad + 120;
        const chipW = Math.min(120, (W - pad - startX - (colours.length - 1) * 10) / colours.length);
        colours.forEach((hex, i) => {
          const cx = startX + i * (chipW + 10);
          roundRect(ctx, cx, paletteY + 8, chipW, 40, 10);
          ctx.fillStyle = hex;
          ctx.fill();
          ctx.fillStyle = T.inkFor(hex);
          ctx.font = `500 12px ${sans}`;
          if (chipW >= 70) ctx.fillText(hex.toUpperCase(), cx + 10, paletteY + 33);
        });
      }

      // Footer
      ctx.strokeStyle = theme.line;
      ctx.beginPath();
      ctx.moveTo(pad, footerY - 8);
      ctx.lineTo(W - pad, footerY - 8);
      ctx.stroke();

      ctx.save();
      ctx.translate(pad, footerY + 6);
      ctx.scale(0.8, 0.8);
      ctx.fillStyle = theme.text;
      ctx.strokeStyle = theme.text;
      ctx.lineWidth = 1.8;
      ctx.save();
      ctx.clip(MARK_OUTLINE);
      ctx.fill(MARK_FILL);
      ctx.restore();
      ctx.stroke(MARK_OUTLINE);
      ctx.restore();

      ctx.fillStyle = theme.text;
      ctx.font = `600 26px ${serif}`;
      ctx.fillText(T.BRAND.name, pad + 34, footerY + 27);

      ctx.fillStyle = theme.muted;
      ctx.font = `400 14px ${sans}`;
      ctx.textAlign = "right";
      ctx.fillText(T.BRAND.tagline, W - pad, footerY + 25);
      ctx.textAlign = "left";

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const url = URL.createObjectURL(blob);
      const slug = (title || "outfit").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "outfit";
      const link = h("a", { href: url, download: `${slug}-${gameKey}.png` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      T.toast("Image downloaded");
    } catch (error) {
      console.error(error);
      T.toast("Export failed — try again");
    } finally {
      el.export.textContent = label;
      el.export.disabled = outfit.count() === 0;
    }
  }

  el.export.addEventListener("click", exportImage);

  /* ---------------- Boot ---------------- */

  T.loadCatalog(gameKey)
    .then((items) => {
      state.items = items;
      items.forEach((item) => state.byKey.set(keyOf(item), item));
      renderBoard();
      renderPresets();
      outfit.subscribe(() => {
        renderBoard();
        renderPresets();
      });
    })
    .catch((error) => {
      console.error(error);
      el.board.replaceChildren(h("p", { class: "muted" }, "Couldn't load items. Refresh to try again."));
    });
})();
