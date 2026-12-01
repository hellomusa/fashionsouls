/* Tincture — shared core: config, theme, colour maths, catalog and outfit storage. */
(function () {
  "use strict";

  const BRAND = {
    name: "Tincture",
    tagline: "Colour-matched fashion for FromSoftware games",
  };

  const GAMES = [
    { key: "eldenring", title: "Elden Ring", cover: "elden-ring" },
    { key: "bloodborne", title: "Bloodborne", cover: "bloodborne", offhand: "Firearms" },
    { key: "demonssouls", title: "Demon's Souls", cover: "demons-souls" },
    { key: "ds1", title: "Dark Souls Remastered", short: "Dark Souls", cover: "dark-souls" },
    { key: "ds2", title: "Dark Souls II", cover: "dark-souls-2" },
    { key: "ds3", title: "Dark Souls III", cover: "dark-souls-3" },
  ];

  // Item types as stored in the data files.
  const TYPES = ["head", "chest", "hands", "legs", "weapons", "shields"];

  // Outfit slots. Weapons and shields can go in either hand.
  const SLOTS = [
    { id: "head", label: "Head", accepts: ["head"] },
    { id: "chest", label: "Chest", accepts: ["chest"] },
    { id: "hands", label: "Hands", accepts: ["hands"] },
    { id: "legs", label: "Legs", accepts: ["legs"] },
    { id: "main", label: "Main hand", accepts: ["weapons", "shields"] },
    { id: "off", label: "Off hand", accepts: ["shields", "weapons"] },
  ];

  function getGame(key) {
    return GAMES.find((game) => game.key === key) || null;
  }

  function typeLabel(type, game) {
    const labels = {
      head: "Head",
      chest: "Chest",
      hands: "Hands",
      legs: "Legs",
      weapons: "Weapons",
      shields: (game && game.offhand) || "Shields",
    };
    return labels[type] || type;
  }

  /* ---------- Storage ---------- */

  const store = {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(`tincture:${key}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (error) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(`tincture:${key}`, JSON.stringify(value));
      } catch (error) {
        /* storage full or blocked — the session still works */
      }
    },
  };

  /* ---------- Theme ---------- */

  function currentTheme() {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
  }

  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("tincture:theme", theme);
    } catch (error) {
      /* ignore */
    }
    document.dispatchEvent(new CustomEvent("tincture:theme", { detail: theme }));
  }

  /* ---------- Colour maths ----------
     Colours are compared in CIELAB using a CIE94-style distance with lightness
     strongly de-weighted, so a dark red and a light red still read as "red". */

  const labCache = new Map();

  function hexToLab(hex) {
    if (labCache.has(hex)) return labCache.get(hex);
    const value = parseInt(hex.slice(1), 16);
    const channel = (c) => {
      c /= 255;
      return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92;
    };
    const r = channel((value >> 16) & 255);
    const g = channel((value >> 8) & 255);
    const b = channel(value & 255);

    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
    const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
    const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);

    const lab = [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    labCache.set(hex, lab);
    return lab;
  }

  function labDistance(a, b) {
    const KL = 5.0;
    const K1 = 0.048;
    const K2 = 0.014;
    const dL = a[0] - b[0];
    const dA = a[1] - b[1];
    const dB = a[2] - b[2];
    const c1 = Math.hypot(a[1], a[2]);
    const c2 = Math.hypot(b[1], b[2]);
    const dC = c1 - c2;
    const dH = Math.sqrt(Math.max(0, dA * dA + dB * dB - dC * dC));
    const l = dL / KL;
    const c = dC / (1 + K1 * c1);
    const h = dH / (1 + K2 * c1);
    return Math.sqrt(Math.max(0, l * l + c * c + h * h));
  }

  /** Distance between a target colour and an item, blending primary and closest secondary. */
  function itemDistance(targetLab, item, secondaryWeight) {
    const primary = labDistance(targetLab, hexToLab(item.primaryColor));
    const secondaries = (item.secondaryColors || []).map((hex) => labDistance(targetLab, hexToLab(hex)));
    const secondary = secondaries.length ? Math.min(...secondaries) : primary;
    return (1 - secondaryWeight) * primary + secondaryWeight * secondary;
  }

  function isHex(value) {
    return /^#[0-9a-f]{6}$/i.test(value || "");
  }

  function normalizeHex(value) {
    let v = String(value || "").trim();
    if (!v.startsWith("#")) v = `#${v}`;
    if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
    return isHex(v) ? v.toLowerCase() : null;
  }

  /** Readable text colour (black/white) on a given background. */
  function inkFor(hex) {
    const lab = hexToLab(hex);
    return lab[0] > 62 ? "#14110d" : "#f6f2ea";
  }

  /* ---------- Catalog ---------- */

  const catalogs = new Map();

  function iconUrl(gameKey, item) {
    return `pages/${gameKey}/icons/${item.image.split("/").map(encodeURIComponent).join("/")}`;
  }

  async function loadCatalog(gameKey) {
    if (catalogs.has(gameKey)) return catalogs.get(gameKey);
    const promise = fetch(`pages/${gameKey}/typed_items_for_web.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load items (${response.status})`);
        return response.json();
      })
      .then((items) =>
        items
          .filter((item) => item && item.name && item.image && isHex(item.primaryColor))
          .map((item, index) => ({
            ...item,
            id: index,
            secondaryColors: (item.secondaryColors || []).filter(isHex),
          }))
      );
    catalogs.set(gameKey, promise);
    return promise;
  }

  /* ---------- Outfit ---------- */

  function emptyOutfit() {
    return {};
  }

  function sanitizeOutfit(raw) {
    const outfit = {};
    if (!raw || typeof raw !== "object") return outfit;
    SLOTS.forEach((slot) => {
      const entry = raw[slot.id];
      if (entry && typeof entry.name === "string" && typeof entry.image === "string") {
        outfit[slot.id] = { name: entry.name, image: entry.image, type: entry.type };
      }
    });
    return outfit;
  }

  function createOutfitStore(gameKey) {
    const key = `${gameKey}:outfit`;
    const nameKey = `${gameKey}:outfit-name`;
    const listeners = new Set();
    let outfit = sanitizeOutfit(store.get(key, emptyOutfit()));

    function emit() {
      store.set(key, outfit);
      listeners.forEach((fn) => fn(outfit));
    }

    return {
      get: () => outfit,
      count: () => Object.keys(outfit).length,
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      /** Choose the best slot for an item: its natural slot, or the other hand if that one's taken. */
      slotFor(item) {
        const candidates = SLOTS.filter((slot) => slot.accepts.includes(item.type));
        if (!candidates.length) return null;
        const preferred = candidates.find((slot) => slot.accepts[0] === item.type) || candidates[0];
        if (!outfit[preferred.id]) return preferred.id;
        const free = candidates.find((slot) => !outfit[slot.id]);
        return (free || preferred).id;
      },
      equip(item, slotId) {
        const target = slotId || this.slotFor(item);
        if (!target) return null;
        outfit = { ...outfit, [target]: { name: item.name, image: item.image, type: item.type } };
        emit();
        return target;
      },
      remove(slotId) {
        if (!outfit[slotId]) return;
        const next = { ...outfit };
        delete next[slotId];
        outfit = next;
        emit();
      },
      clear() {
        outfit = emptyOutfit();
        emit();
      },
      replace(next) {
        outfit = sanitizeOutfit(next);
        emit();
      },
      has(item) {
        return Object.values(outfit).some((entry) => entry.name === item.name && entry.image === item.image);
      },
      getName: () => store.get(nameKey, ""),
      setName: (value) => store.set(nameKey, String(value || "").slice(0, 60)),
    };
  }

  function createPresetStore(gameKey) {
    const key = `${gameKey}:presets`;
    let presets = (store.get(key, []) || []).filter((preset) => preset && preset.id);

    function save() {
      store.set(key, presets);
    }

    return {
      all: () => presets,
      add(name, outfit) {
        const preset = {
          id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          name: name || `Outfit ${presets.length + 1}`,
          outfit: sanitizeOutfit(outfit),
          updated: Date.now(),
        };
        presets = [preset, ...presets];
        save();
        return preset;
      },
      update(id, changes) {
        presets = presets.map((preset) =>
          preset.id === id
            ? {
                ...preset,
                ...changes,
                outfit: changes.outfit ? sanitizeOutfit(changes.outfit) : preset.outfit,
                updated: Date.now(),
              }
            : preset
        );
        save();
      },
      remove(id) {
        presets = presets.filter((preset) => preset.id !== id);
        save();
      },
    };
  }

  /* ---------- DOM helpers ---------- */

  function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.entries(attrs).forEach(([key, value]) => {
        if (value === null || value === undefined || value === false) return;
        if (key === "class") node.className = value;
        else if (key === "style" && typeof value === "object") {
          Object.entries(value).forEach(([prop, val]) => node.style.setProperty(prop, val));
        }
        else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
        else if (key === "dataset") Object.assign(node.dataset, value);
        else if (value === true) node.setAttribute(key, "");
        else node.setAttribute(key, value);
      });
    }
    children.flat(Infinity).forEach((child) => {
      if (child === null || child === undefined || child === false) return;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    external: '<path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 01-1 1H6a1 1 0 01-1-1V8a1 1 0 011-1h4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    drop: '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 01-12 0c0-4.1 6-10.5 6-10.5z"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 19h14"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    shirt: '<path d="M9 4l-5 3 2 4 2-1v10h8V10l2 1 2-4-5-3c-.5 1.5-1.7 2.3-3 2.3S9.5 5.5 9 4z"/>',
    save: '<path d="M5 5h11l3 3v11H5z"/><path d="M8 5v5h7V5M8 19v-5h8v5"/>',
    shuffle: '<path d="M4 7h3c4 0 6 10 10 10h3M4 17h3c1.5 0 2.7-1.4 3.7-3M14 9.3C15 8 16 7 17 7h3M18 4l2 3-2 3M18 14l2 3-2 3"/>',
  };

  function icon(name, size = 18) {
    const span = document.createElement("span");
    span.className = "icon";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`;
    return span;
  }

  let toastTimer = null;
  function toast(message) {
    let node = document.querySelector(".toast");
    if (!node) {
      node = h("div", { class: "toast", role: "status", "aria-live": "polite" });
      document.body.append(node);
    }
    node.textContent = message;
    node.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("is-visible"), 2200);
  }

  /* ---------- Shared chrome: header menu + theme toggle ---------- */

  function initChrome() {
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      const sync = () => {
        const light = currentTheme() === "light";
        button.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
        button.title = button.getAttribute("aria-label");
      };
      sync();
      button.addEventListener("click", () => {
        setTheme(currentTheme() === "light" ? "dark" : "light");
        sync();
      });
    });

    // Close any open <details> menu when clicking elsewhere or pressing Escape.
    document.addEventListener("click", (event) => {
      document.querySelectorAll("details[data-menu][open]").forEach((menu) => {
        if (!menu.contains(event.target)) menu.removeAttribute("open");
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      document.querySelectorAll("details[data-menu][open]").forEach((menu) => {
        menu.removeAttribute("open");
        menu.querySelector("summary")?.focus();
      });
    });

    const navToggle = document.querySelector("[data-nav-toggle]");
    const nav = document.getElementById("site-nav");
    if (navToggle && nav) {
      navToggle.addEventListener("click", () => {
        const open = document.body.classList.toggle("nav-open");
        navToggle.setAttribute("aria-expanded", String(open));
      });
      nav.addEventListener("click", (event) => {
        if (event.target.closest("a")) {
          document.body.classList.remove("nav-open");
          navToggle.setAttribute("aria-expanded", "false");
        }
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initChrome);
  } else {
    initChrome();
  }

  window.Tincture = {
    BRAND,
    GAMES,
    TYPES,
    SLOTS,
    getGame,
    typeLabel,
    store,
    currentTheme,
    setTheme,
    hexToLab,
    labDistance,
    itemDistance,
    isHex,
    normalizeHex,
    inkFor,
    iconUrl,
    loadCatalog,
    createOutfitStore,
    createPresetStore,
    sanitizeOutfit,
    h,
    icon,
    toast,
  };
})();
