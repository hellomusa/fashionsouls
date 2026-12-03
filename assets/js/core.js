/* Fashion Souls — shared core: config, theme, colour maths, catalog and outfit storage. */
(function () {
  "use strict";

  const BRAND = {
    name: "Fashion Souls",
    tagline: "Colour-matched armour for Souls games",
  };

  const GAMES = [
    { key: "eldenring", title: "Elden Ring", cover: "elden-ring", stats: true },
    { key: "bloodborne", title: "Bloodborne", cover: "bloodborne", offhand: "Firearms" },
    { key: "demonssouls", title: "Demon's Souls", cover: "demons-souls", wiki: "https://demonssouls.wiki.fextralife.com/" },
    { key: "ds1", title: "Dark Souls Remastered", short: "Dark Souls", cover: "dark-souls", wiki: "https://darksouls.wiki.fextralife.com/" },
    { key: "ds2", title: "Dark Souls II", cover: "dark-souls-2" },
    { key: "ds3", title: "Dark Souls III", cover: "dark-souls-3", stats: true },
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
        const raw = localStorage.getItem(`fashionsouls:${key}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (error) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(`fashionsouls:${key}`, JSON.stringify(value));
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
      localStorage.setItem("fashionsouls:theme", theme);
    } catch (error) {
      /* ignore */
    }
    document.dispatchEvent(new CustomEvent("fashionsouls:theme", { detail: theme }));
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

  /** Icon URL. `hd` gives the 400 px version used by the figure and detail views. */
  function iconUrl(gameKey, item, options = {}) {
    const folder = options.hd ? "hd" : "icons";
    return `pages/${gameKey}/${folder}/${item.image.split("/").map(encodeURIComponent).join("/")}`;
  }

  /** <img> that tries the HD icon first and quietly falls back to the standard one. */
  function hdImage(gameKey, item, attrs = {}) {
    const img = h("img", { ...attrs, src: iconUrl(gameKey, item, { hd: true }) });
    img.addEventListener("error", () => {
      const fallback = iconUrl(gameKey, item);
      if (!img.src.endsWith(fallback)) img.src = fallback;
    }, { once: true });
    return img;
  }

  /**
   * Wiki page for an item. Most items carry one in the data; for games that
   * don't, build it the way the wiki names pages: "Item+Name", variants such as
   * "(Altered)" or "(Female)" share the base item's page.
   */
  function wikiUrl(gameKey, name) {
    const game = getGame(gameKey);
    if (!game || !game.wiki) return null;
    const base = name.replace(/\s*\([^)]*\)\s*$/, "").trim();
    return game.wiki + encodeURIComponent(base).replace(/%20/g, "+").replace(/'/g, "%27");
  }

  /** Short name of the site a wiki link points to. */
  function wikiName(link) {
    if (!link) return "";
    if (link.includes("fextralife")) return "Fextralife";
    if (link.includes("fandom")) return "Fandom";
    return "the wiki";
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
            link: item.link || wikiUrl(gameKey, item.name),
            secondaryColors: (item.secondaryColors || []).filter(isHex),
          }))
      );
    catalogs.set(gameKey, promise);
    return promise;
  }

  /* ---------- Stats (weight, requirements) ----------
     Optional per game: pages/<game>/stats.json, built by tools/fetch_stats.py. */

  const statsCache = new Map();

  function loadStats(gameKey) {
    if (!getGame(gameKey)?.stats) return Promise.resolve(null);
    if (!statsCache.has(gameKey)) {
      statsCache.set(
        gameKey,
        fetch(`pages/${gameKey}/stats.json`)
          .then((response) => (response.ok ? response.json() : null))
          .then((data) => (data && data.stats ? data : null))
          .catch(() => null)
      );
    }
    return statsCache.get(gameKey);
  }

  /** Elden Ring's equip-load rolls, by share of max equip load. */
  function equipRoll(weight, maxLoad) {
    if (!(maxLoad > 0)) return null;
    const ratio = weight / maxLoad;
    const name = ratio < 0.3 ? "Light" : ratio < 0.7 ? "Medium" : ratio <= 1 ? "Heavy" : "Overloaded";
    return { name, ratio };
  }

  function formatWeight(value) {
    return value.toFixed(1);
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

  /* One store per game per page: the stage and the wardrobe share an outfit and its undo history. */
  const storeCache = new Map();
  function shared(kind, gameKey, make) {
    const key = `${kind}:${gameKey}`;
    if (!storeCache.has(key)) storeCache.set(key, make());
    return storeCache.get(key);
  }

  function createOutfitStore(gameKey) {
    return shared("createOutfitStore", gameKey, () => createOutfitStoreFresh(gameKey));
  }

  function createOutfitStoreFresh(gameKey) {
    const key = `${gameKey}:outfit`;
    const nameKey = `${gameKey}:outfit-name`;
    const lockKey = `${gameKey}:locks`;
    const listeners = new Set();
    let outfit = sanitizeOutfit(store.get(key, emptyOutfit()));
    let locks = new Set((store.get(lockKey, []) || []).filter((id) => SLOTS.some((slot) => slot.id === id)));
    const history = [];

    function commit(next) {
      if (JSON.stringify(next) === JSON.stringify(outfit)) return;
      history.push(outfit);
      if (history.length > 60) history.shift();
      outfit = next;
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
        commit({ ...outfit, [target]: { name: item.name, image: item.image, type: item.type } });
        return target;
      },
      remove(slotId) {
        if (!outfit[slotId]) return;
        const next = { ...outfit };
        delete next[slotId];
        commit(next);
      },
      clear() {
        commit(emptyOutfit());
      },
      replace(next) {
        commit(sanitizeOutfit(next));
      },
      has(item) {
        return Object.values(outfit).some((entry) => entry.name === item.name && entry.image === item.image);
      },
      canUndo: () => history.length > 0,
      undo() {
        if (!history.length) return false;
        outfit = history.pop();
        store.set(key, outfit);
        listeners.forEach((fn) => fn(outfit));
        return true;
      },
      isLocked: (slotId) => locks.has(slotId),
      toggleLock(slotId) {
        if (locks.has(slotId)) locks.delete(slotId);
        else locks.add(slotId);
        store.set(lockKey, [...locks]);
        listeners.forEach((fn) => fn(outfit));
        return locks.has(slotId);
      },
      getName: () => store.get(nameKey, ""),
      setName: (value) => store.set(nameKey, String(value || "").slice(0, 60)),
    };
  }

  /* ---------- Stylist: colour-led suggestions ---------- */

  const toEntry = (item) => ({ name: item.name, image: item.image, type: item.type });

  /** Items that fit a slot, scored against reference colours (lower is closer). */
  function rankForSlot(items, slotId, references, exclude = new Set()) {
    const slot = SLOTS.find((entry) => entry.id === slotId);
    // Hands prefer their natural type: weapons in the main hand, shields in the off hand.
    const primaryType = slot.accepts[0];
    const pool = items.filter((item) => item.type === primaryType && !exclude.has(`${item.name}|${item.image}`));
    if (!references.length) return pool.map((item) => ({ item, score: 0 }));
    const labs = references.map((hex) => hexToLab(hex));
    return pool
      .map((item) => ({
        item,
        score: Math.min(...labs.map((lab) => itemDistance(lab, item, 0.35))),
      }))
      .sort((a, b) => a.score - b.score);
  }

  function outfitColours(outfit, byKey, slots = null) {
    return Object.entries(outfit)
      .filter(([slotId]) => !slots || slots.includes(slotId))
      .map(([, entry]) => byKey.get(`${entry.name}|${entry.image}`))
      .filter(Boolean)
      .map((item) => item.primaryColor);
  }

  const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

  const Stylist = {
    /** Fill empty slots with the closest colour matches to what's already worn. */
    complete(items, outfit, byKey) {
      const references = outfitColours(outfit, byKey);
      if (!references.length) return null;
      const next = { ...outfit };
      const used = new Set(Object.values(outfit).map((entry) => `${entry.name}|${entry.image}`));
      SLOTS.forEach((slot) => {
        if (next[slot.id]) return;
        const best = rankForSlot(items, slot.id, references, used)[0];
        if (best) {
          next[slot.id] = toEntry(best.item);
          used.add(`${best.item.name}|${best.item.image}`);
        }
      });
      return next;
    },

    /**
     * Re-roll every unlocked slot with a random pick from the closest matches.
     * The palette comes from locked pieces; with nothing locked, a random anchor
     * piece sets it, so every roll still holds together.
     */
    shuffle(items, outfit, byKey, isLocked = () => false) {
      const next = {};
      SLOTS.forEach((slot) => {
        if (isLocked(slot.id) && outfit[slot.id]) next[slot.id] = outfit[slot.id];
      });
      let references = outfitColours(next, byKey);
      const used = new Set(Object.values(next).map((entry) => `${entry.name}|${entry.image}`));
      const order = ["chest", "legs", "head", "hands", "main", "off"].filter((id) => !next[id]);
      if (!references.length) {
        const anchorSlot = order.includes("chest") ? "chest" : order[0];
        if (!anchorSlot) return next;
        const anchor = pickRandom(rankForSlot(items, anchorSlot, []));
        if (!anchor) return next;
        next[anchorSlot] = toEntry(anchor.item);
        used.add(`${anchor.item.name}|${anchor.item.image}`);
        references = [anchor.item.primaryColor];
      }
      order.forEach((slotId) => {
        if (next[slotId]) return;
        const ranked = rankForSlot(items, slotId, references, used).slice(0, 8);
        const pick = pickRandom(ranked);
        if (pick) {
          next[slotId] = toEntry(pick.item);
          used.add(`${pick.item.name}|${pick.item.image}`);
        }
      });
      return next;
    },

    /** Alternatives for one slot, closest to the rest of the outfit first. */
    alternatives(items, outfit, byKey, slotId, limit = 12) {
      const others = Object.keys(outfit).filter((id) => id !== slotId);
      const references = outfitColours(outfit, byKey, others);
      return rankForSlot(items, slotId, references).slice(0, limit).map((entry) => entry.item);
    },
  };

  /** Pieces the player has marked as owned, per game. */
  function createOwnedStore(gameKey) {
    return shared("createOwnedStore", gameKey, () => createOwnedStoreFresh(gameKey));
  }

  function createOwnedStoreFresh(gameKey) {
    const key = `${gameKey}:owned`;
    let owned = new Set(store.get(key, []) || []);
    const listeners = new Set();
    const idOf = (item) => `${item.name}|${item.image}`;
    return {
      has: (item) => owned.has(idOf(item)),
      count: () => owned.size,
      toggle(item) {
        const id = idOf(item);
        if (owned.has(id)) owned.delete(id);
        else owned.add(id);
        store.set(key, [...owned]);
        listeners.forEach((fn) => fn());
        return owned.has(id);
      },
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
  }

  function createPresetStore(gameKey) {
    return shared("createPresetStore", gameKey, () => createPresetStoreFresh(gameKey));
  }

  function createPresetStoreFresh(gameKey) {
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

  /* ---------- Armour sets ----------
     The data has no set field, so sets come from names, which follow two
     patterns: "Alva Helm / Alva Armor / ..." and "Helm of Favor / Armor of
     Favor / ...". A set needs at least three of the four armour slots.
     Variants such as "(Altered)" or "(Female)" fill a slot only when the
     base piece is missing. */

  const ARMOUR = ["head", "chest", "hands", "legs"];

  function setKey(name) {
    const base = name.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const of = base.match(/^(.+?)\s+of\s+(the\s+)?(.+)$/i);
    if (of && of[1].split(/\s+/).length <= 2) return { key: `of ${of[3]}`.toLowerCase(), label: of[3] };
    const words = base.split(/\s+/);
    if (words.length < 2) return null;
    const label = words.slice(0, -1).join(" ");
    return { key: label.toLowerCase(), label: label.replace(/'s$/, "'s") };
  }

  const setCache = new WeakMap();

  function armourSets(items) {
    if (setCache.has(items)) return setCache.get(items);
    const groups = new Map();
    items.forEach((item) => {
      if (!ARMOUR.includes(item.type)) return;
      const found = setKey(item.name);
      if (!found) return;
      if (!groups.has(found.key)) groups.set(found.key, { key: found.key, name: found.label, pieces: {} });
      const group = groups.get(found.key);
      const current = group.pieces[item.type];
      const variant = /\(/.test(item.name);
      if (!current || (/\(/.test(current.name) && !variant)) group.pieces[item.type] = item;
    });
    const sets = [...groups.values()]
      .filter((set) => Object.keys(set.pieces).length >= 3)
      .map((set) => ({
        ...set,
        list: ARMOUR.map((type) => set.pieces[type]).filter(Boolean),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    setCache.set(items, sets);
    return sets;
  }

  /* ---------- Share links ----------
     A look travels in the URL as readable names, one parameter per slot:
     ds3.html?head=Alva+Helm&chest=Alva+Armor&name=Wandering+Alva
     Names survive data changes better than indexes, and the link stays
     legible when pasted. */

  const SHARE_KEYS = { head: "head", chest: "chest", hands: "hands", legs: "legs", main: "main", off: "off" };

  function shareUrl(gameKey, outfit, name) {
    const params = new URLSearchParams();
    SLOTS.forEach((slot) => {
      if (outfit[slot.id]) params.set(SHARE_KEYS[slot.id], outfit[slot.id].name);
    });
    if (name) params.set("name", name);
    const base = location.href.replace(/[^/]*([?#].*)?$/, "");
    return `${base}${gameKey}.html?${params.toString()}`;
  }

  /** Read a shared look from the current URL; null if there isn't one. */
  function readSharedLook(items) {
    const params = new URLSearchParams(location.search);
    if (!SLOTS.some((slot) => params.has(SHARE_KEYS[slot.id]))) return null;
    const outfit = {};
    let missing = 0;
    SLOTS.forEach((slot) => {
      const wanted = params.get(SHARE_KEYS[slot.id]);
      if (!wanted) return;
      const item =
        items.find((i) => i.name === wanted && slot.accepts.includes(i.type)) ||
        items.find((i) => i.name.toLowerCase() === wanted.toLowerCase() && slot.accepts.includes(i.type));
      if (item) outfit[slot.id] = { name: item.name, image: item.image, type: item.type };
      else missing++;
    });
    return { outfit, name: (params.get("name") || "").slice(0, 60), missing };
  }

  /** Share via the system sheet where there is one, else copy to the clipboard. */
  async function shareLink(url, title) {
    if (navigator.share && matchMedia("(hover: none)").matches) {
      try {
        await navigator.share({ title, url });
        return "shared";
      } catch (error) {
        if (error && error.name === "AbortError") return "cancelled";
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      return "copied";
    } catch (error) {
      window.prompt("Copy this link", url);
      return "prompted";
    }
  }

  /* ---------- Outfit names ---------- */

  function colourWords(hex) {
    const [L, A, B] = hexToLab(hex);
    const chroma = Math.hypot(A, B);
    if (chroma < 11) {
      if (L < 28) return ["Obsidian", "Shadow", "Sable", "Ashen"];
      if (L < 62) return ["Iron", "Slate", "Grey", "Pewter"];
      return ["Pale", "Ivory", "Silver", "Bone"];
    }
    const hue = (Math.atan2(B, A) * 180) / Math.PI;
    const deg = (hue + 360) % 360;
    if (deg < 35 || deg >= 345) return L < 40 ? ["Blood", "Wine", "Sanguine"] : ["Crimson", "Scarlet", "Ember"];
    if (deg < 70) return L < 50 ? ["Umber", "Rust", "Bronze"] : ["Amber", "Copper", "Sunset"];
    if (deg < 105) return L < 45 ? ["Ochre", "Tarnished-gold", "Olive"] : ["Gilded", "Golden", "Honeyed"];
    if (deg < 190) return L < 45 ? ["Moss", "Fen", "Verdant"] : ["Jade", "Verdant", "Sage"];
    if (deg < 290) return L < 38 ? ["Midnight", "Cobalt", "Abyssal"] : L > 68 ? ["Frost", "Glacial", "Azure"] : ["Azure", "Cobalt", "Starlit"];
    return L < 40 ? ["Dusk", "Violet", "Plum"] : ["Amethyst", "Violet", "Rose"];
  }

  const NOUNS = ["Wanderer", "Knight", "Pilgrim", "Sentinel", "Herald", "Duelist", "Warden", "Exile", "Vagrant", "Champion", "Penitent", "Sellsword"];
  const GAME_NOUNS = {
    eldenring: ["Tarnished", "Knight", "Sorcerer"],
    bloodborne: ["Hunter", "Hunter", "Vileblood"],
    ds3: ["Ashen One", "Unkindled"],
    ds1: ["Undead", "Chosen Undead"],
    ds2: ["Bearer", "Drangleic Knight"],
    demonssouls: ["Slayer", "Boletarian"],
  };

  function hashString(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  /** A stable, palette-based name such as "The Gilded Wanderer". */
  function suggestName(outfit, byKey, gameKey) {
    const order = ["chest", "legs", "head", "hands", "main", "off"];
    const lead = order.map((id) => outfit[id] && byKey.get(`${outfit[id].name}|${outfit[id].image}`)).find(Boolean);
    if (!lead) return "";
    const seed = hashString(Object.values(outfit).map((entry) => entry.name).sort().join("|"));
    const adjectives = colourWords(lead.primaryColor);
    const nouns = seed % 3 === 0 && GAME_NOUNS[gameKey] ? GAME_NOUNS[gameKey] : NOUNS;
    const adjective = adjectives[seed % adjectives.length].replace("-", " ");
    const noun = nouns[(seed >>> 8) % nouns.length];
    return `The ${adjective} ${noun}`;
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
    prev: '<path d="M15 6l-6 6 6 6"/>',
    next: '<path d="M9 6l6 6-6 6"/>',
    more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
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
    sparkle: '<path d="M12 3.5l1.6 4.4 4.4 1.6-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.1" fill="currentColor"/><circle cx="15" cy="15" r="1.1" fill="currentColor"/><circle cx="15" cy="9" r="1.1" fill="currentColor"/><circle cx="9" cy="15" r="1.1" fill="currentColor"/>',
    undo: '<path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H14a5.5 5.5 0 010 11h-3"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
    unlock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 016.8-1.2"/>',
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

    // Keep popovers on screen: if one would spill past an edge, anchor it to
    // the other side of its button.
    document.addEventListener("toggle", (event) => {
      const menu = event.target;
      if (!(menu instanceof HTMLDetailsElement) || !menu.open) return;
      const pop = menu.querySelector(":scope > .popover");
      if (!pop) return;
      pop.style.left = pop.style.right = "";
      const edge = 8;
      const rect = pop.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      if (rect.right > width - edge) {
        pop.style.left = "auto";
        pop.style.right = "0";
      } else if (rect.left < edge) {
        pop.style.left = "0";
        pop.style.right = "auto";
      }
    }, true);

    // Close any open <details> menu when touching elsewhere or pressing Escape.
    // pointerdown, not click: iOS Safari sends no click for taps on plain text or background.
    document.addEventListener("pointerdown", (event) => {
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

  window.FashionSouls = {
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
    hdImage,
    loadCatalog,
    createOutfitStore,
    createOwnedStore,
    createPresetStore,
    wikiUrl,
    wikiName,
    Stylist,
    suggestName,
    shareUrl,
    readSharedLook,
    loadStats,
    equipRoll,
    armourSets,
    formatWeight,
    shareLink,
    sanitizeOutfit,
    h,
    icon,
    toast,
  };
})();
