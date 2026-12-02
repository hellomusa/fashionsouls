// Size audit: runs every head, hands, shield and weapon icon in every game
// through the figure's real sizing (FashionSouls.Figure.sizePiece), prints size
// percentiles in metres and writes a gallery of the smallest and largest
// pieces per slot at true scale, next to the mannequin's head or hand.
//
//   python3 -m http.server 8000            (from the repo root)
//   node tools/qa/size-audit.js out/        [kinds]  e.g. head,hands
//
// Env: BASE_URL (default http://localhost:8000/)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const outDir = process.argv[2] || "qa-out";
const slots = (process.argv[3] || "head,hands,off,main").split(",");
const base = process.env.BASE_URL || "http://localhost:8000/";

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  page.on("pageerror", (error) => console.error("page error:", error.message));
  await page.goto(`${base}ds3-outfit.html`);

  const result = await page.evaluate(async (slots) => {
    const T = window.FashionSouls;
    const F = T.Figure;
    const typesFor = { head: ["head"], hands: ["hands"], off: ["shields"], main: ["weapons"] };
    const rows = [];
    for (const game of T.GAMES.map((g) => g.key)) {
      const cfg = F.tuning(game);
      const items = await T.loadCatalog(game);
      for (const slot of slots) {
        for (const item of items.filter((i) => typesFor[slot].includes(i.type))) {
          let piece;
          try {
            piece = await F.prepare(game, item, { upright: item.type === "weapons" });
          } catch (error) {
            continue;
          }
          const { kind, s } = F.sizePiece(slot, piece, item.type, cfg);
          rows.push({ game, slot, kind, name: item.name, h: piece.h * s, w: piece.w * s, mass: Math.sqrt(piece.area) * s, piece });
        }
      }
    }

    const pct = (list, f) => {
      const v = list.map(f).sort((a, b) => a - b);
      return [0.01, 0.1, 0.5, 0.9, 0.99].map((p) => v[Math.floor(p * (v.length - 1))].toFixed(2)).join(" / ");
    };
    const stats = {};
    const galleries = [];
    for (const slot of slots) {
      const list = rows.filter((r) => r.slot === slot).sort((a, b) => a.mass - b.mass);
      if (!list.length) continue;
      stats[slot] = { count: list.length, "height p1/p10/p50/p90/p99": pct(list, (r) => r.h), "width": pct(list, (r) => r.w), "mass": pct(list, (r) => r.mass) };

      const pick = [...list.slice(0, 10), ...list.slice(-6)];
      const ppm = 300;
      const cell = 0.62 * ppm;
      const H = 1.35 * ppm + 44;
      const canvas = document.createElement("canvas");
      canvas.width = cell * pick.length;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#111";
      ctx.fillRect(0, 0, canvas.width, H);
      pick.forEach((r, i) => {
        const cx = i * cell + cell / 2;
        const base = H - 34;
        ctx.fillStyle = "rgba(236,228,216,0.14)";
        ctx.beginPath();
        if (slot === "head") ctx.ellipse(cx, base - 0.11 * ppm, 0.082 * ppm, 0.108 * ppm, 0, 0, 7);
        if (slot === "hands") ctx.ellipse(cx, base - 0.06 * ppm, 0.035 * ppm, 0.06 * ppm, 0, 0, 7);
        ctx.fill();
        ctx.drawImage(r.piece.canvas, cx - (r.w * ppm) / 2, base - r.h * ppm, r.w * ppm, r.h * ppm);
        ctx.fillStyle = "#bbb";
        ctx.font = "11px sans-serif";
        ctx.fillText(`${r.game} ${r.name}`.slice(0, 30), i * cell + 4, H - 18);
        ctx.fillText(`${r.h.toFixed(2)} × ${r.w.toFixed(2)} m · ${r.kind}`, i * cell + 4, H - 5);
        if (i === 9) {
          ctx.fillStyle = "#c9a46c";
          ctx.fillRect(i * cell + cell - 1, 0, 2, H);
        }
      });
      galleries.push({ slot, url: canvas.toDataURL("image/png") });
    }
    return { stats, galleries };
  }, slots);

  console.log(JSON.stringify(result.stats, null, 2));
  for (const g of result.galleries) {
    const file = path.join(outDir, `size-audit-${g.slot}.png`);
    fs.writeFileSync(file, Buffer.from(g.url.split(",")[1], "base64"));
    console.log("wrote", file);
  }
  await browser.close();
})();
