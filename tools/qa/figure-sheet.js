// Figure sheet: dresses the figure in random complete armour sets (pieces
// sharing a name stem, e.g. "Alva Helm/Armor/Gauntlets/Leggings") plus a
// random weapon and shield, three per game, and writes one contact sheet.
// Use a fixed seed to compare before/after a change.
//
//   python3 -m http.server 8000            (from the repo root)
//   node tools/qa/figure-sheet.js out/ [seed] [dark|light]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const outDir = process.argv[2] || "qa-out";
const seed = Number(process.argv[3] || 1);
const scheme = process.argv[4] || "dark";
const base = process.env.BASE_URL || "http://localhost:8000/";

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ colorScheme: scheme })).newPage();
  page.on("pageerror", (error) => console.error("page error:", error.message));
  await page.goto(`${base}ds3-outfit.html`);

  const url = await page.evaluate(async (seed) => {
    const T = window.FashionSouls;
    let r = seed;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const games = T.GAMES.map((g) => g.key);
    const tileW = 480;
    const tileH = 520;
    const cols = 3;
    const out = document.createElement("canvas");
    out.width = tileW * cols;
    out.height = tileH * games.length;
    const ctx = out.getContext("2d");
    const colours = T.Figure.themeColours();
    ctx.fillStyle = colours.bg;
    ctx.fillRect(0, 0, out.width, out.height);
    for (const [gi, game] of games.entries()) {
      const items = await T.loadCatalog(game);
      const stem = (n) => n.replace(/\s*\(.*\)$/, "").split(" ").slice(0, -1).join(" ");
      const sets = {};
      for (const i of items) {
        if (!["head", "chest", "hands", "legs"].includes(i.type)) continue;
        const k = stem(i.name);
        if (k) (sets[k] = sets[k] || {})[i.type] = i;
      }
      const full = Object.entries(sets).filter(([, v]) => v.head && v.chest && v.hands && v.legs);
      const pick = (list) => list[Math.floor(rnd() * list.length)];
      const entry = (i) => ({ name: i.name, image: i.image, type: i.type });
      for (let k = 0; k < cols; k++) {
        const [name, set] = pick(full);
        const outfit = {
          head: entry(set.head), chest: entry(set.chest), hands: entry(set.hands), legs: entry(set.legs),
          main: entry(pick(items.filter((i) => i.type === "weapons"))),
          off: entry(pick(items.filter((i) => i.type === "shields"))),
        };
        const scene = await T.Figure.compose(game, outfit);
        T.Figure.paint(ctx, scene, { x: k * tileW, y: gi * tileH + 28, width: tileW, height: tileH - 30 }, { colours });
        ctx.fillStyle = colours.muted;
        ctx.font = "12px Inter, sans-serif";
        ctx.fillText(`${game} · ${name}`, k * tileW + 10, gi * tileH + 18);
      }
    }
    return out.toDataURL("image/png");
  }, seed);

  const file = path.join(outDir, `figure-sheet-${scheme}-${seed}.png`);
  fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
  console.log("wrote", file);
  await browser.close();
})();
