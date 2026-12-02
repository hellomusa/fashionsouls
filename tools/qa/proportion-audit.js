// Proportion audit: dresses the figure in many random outfits (any pieces,
// not just matching sets), measures how the parts relate to each other and
// renders the worst outliers for each ratio, so "gloves too big" and similar
// problems show up as numbers and pictures.
//
//   python3 -m http.server 8000            (from the repo root)
//   node tools/qa/proportion-audit.js out/ [outfitsPerGame] [seed]
//
// Ratios use visible mass (sqrt of opaque area, in metres), which follows
// perceived size better than bounding boxes.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const outDir = process.argv[2] || "qa-out";
const perGame = Number(process.argv[3] || 160);
const seed = Number(process.argv[4] || 3);
const base = process.env.BASE_URL || "http://localhost:8000/";

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  page.on("pageerror", (error) => console.error("page error:", error.message));
  await page.goto(`${base}ds3-outfit.html`);

  const result = await page.evaluate(async ({ perGame, seed }) => {
    const T = window.FashionSouls;
    const F = T.Figure;
    let r = seed;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const entry = (i) => ({ name: i.name, image: i.image, type: i.type });
    const mass = (layer) => Math.sqrt(layer.piece.area) * layer.s;

    const samples = [];
    for (const game of T.GAMES.map((g) => g.key)) {
      const items = await T.loadCatalog(game);
      const by = (t) => items.filter((i) => i.type === t);
      const pools = { head: by("head"), chest: by("chest"), hands: by("hands"), legs: by("legs"), weapons: by("weapons"), shields: by("shields") };
      for (let n = 0; n < perGame; n++) {
        const outfit = {
          head: entry(pick(pools.head)), chest: entry(pick(pools.chest)), hands: entry(pick(pools.hands)),
          legs: entry(pick(pools.legs)), main: entry(pick(pools.weapons)), off: entry(pick(pools.shields)),
        };
        const scene = await F.compose(game, outfit);
        const L = (slot) => scene.layers.find((l) => l.slot === slot);
        const head = L("head"), chest = L("chest"), hands = L("hands"), legs = L("legs");
        if (!head || !chest || !hands || !legs) continue;
        const cfg = F.tuning(game);
        const baseHand = F.sizePiece("hands", hands.piece, "hands", cfg).s;
        samples.push({
          game, outfit, scene,
          // Crowns and hats sit on the mannequin's head: compare with that head.
          handToHead: mass(hands) / (scene.hat ? Math.max(mass(head), 0.17) : mass(head)),
          handToChest: mass(hands) / mass(chest),
          headToChest: (scene.hat ? Math.max(mass(head), 0.17) : mass(head)) / mass(chest),
          legsToChest: legs.w / chest.w,
          handHeight: hands.h,
          sleeveBoost: hands.s / baseHand,
          headWidthToChest: head.w / chest.w,
        });
      }
    }

    const metrics = ["handToHead", "handToChest", "headToChest", "headWidthToChest", "legsToChest", "handHeight", "sleeveBoost"];
    const stats = {};
    for (const m of metrics) {
      const v = samples.map((s) => s[m]).sort((a, b) => a - b);
      stats[m] = [0.01, 0.05, 0.5, 0.95, 0.99].map((p) => v[Math.floor(p * (v.length - 1))].toFixed(2)).join(" / ");
    }

    // Galleries: the most extreme outfits for each ratio, high and low.
    const galleries = [];
    const draw = (list, label) => {
      const tileW = 300, tileH = 360;
      const c = document.createElement("canvas");
      c.width = tileW * list.length;
      c.height = tileH;
      const ctx = c.getContext("2d");
      const colours = F.themeColours();
      ctx.fillStyle = colours.bg;
      ctx.fillRect(0, 0, c.width, c.height);
      list.forEach((s, i) => {
        F.paint(ctx, s.scene, { x: i * tileW, y: 20, width: tileW, height: tileH - 40 }, { colours, frame: F.contentFrame(s.scene, 0.05) });
        ctx.fillStyle = "#bbb";
        ctx.font = "11px sans-serif";
        ctx.fillText(`${s.game} ${label}=${s[label].toFixed(2)}`, i * tileW + 6, 13);
        ctx.fillText(`${s.outfit.hands.name}`.slice(0, 40), i * tileW + 6, tileH - 6);
      });
      return c.toDataURL("image/png");
    };
    for (const m of ["handToHead", "handToChest", "headToChest", "legsToChest"]) {
      const sorted = [...samples].sort((a, b) => a[m] - b[m]);
      galleries.push({ name: `${m}-high`, url: draw(sorted.slice(-6).reverse(), m) });
      galleries.push({ name: `${m}-low`, url: draw(sorted.slice(0, 6), m) });
    }
    return { count: samples.length, stats, galleries };
  }, { perGame, seed });

  console.log(`${result.count} outfits`);
  console.log("p1 / p5 / p50 / p95 / p99");
  for (const [k, v] of Object.entries(result.stats)) console.log(k.padEnd(18), v);
  for (const g of result.galleries) {
    const file = path.join(outDir, `proportions-${g.name}.png`);
    fs.writeFileSync(file, Buffer.from(g.url.split(",")[1], "base64"));
  }
  console.log("galleries written to", outDir);
  await browser.close();
})();
