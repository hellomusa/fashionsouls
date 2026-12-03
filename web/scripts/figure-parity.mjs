#!/usr/bin/env node
/**
 * Browser parity for the outfit figure: the old site (assets/js/figure.js)
 * and the React app compose and paint the same random outfits in Chromium,
 * and every layer's position and every painted pixel must match.
 *
 *   npm run parity:figure [-- outfitsPerGame]
 *
 * Starts a static server for the old site and Vite's dev server for the new one.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = new URL("../../", import.meta.url).pathname;
const PER_GAME = Number(process.argv[2] ?? 12);
const GAMES = ["eldenring", "bloodborne", "demonssouls", "ds1", "ds2", "ds3"];
const SLOTS = [
  ["head", ["head"]],
  ["chest", ["chest"]],
  ["hands", ["hands"]],
  ["legs", ["legs"]],
  ["main", ["weapons", "shields"]],
  ["off", ["shields", "weapons"]],
];
const LEGACY_PORT = 8765;

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function outfitsFor(game) {
  const items = JSON.parse(readFileSync(`${ROOT}pages/${game}/typed_items_for_web.json`, "utf8"));
  const random = seeded(game.length * 31337);
  return Array.from({ length: PER_GAME }, () => {
    const outfit = {};
    for (const [slot, accepts] of SLOTS) {
      if (random() > 0.8) continue;
      const pool = items.filter((item) => accepts.includes(item.type));
      const item = pool[Math.floor(random() * pool.length)];
      if (item) outfit[slot] = { name: item.name, image: item.image, type: item.type };
    }
    return outfit;
  });
}

/** Runs in the page: compose, summarise and paint with fixed colours, then hash the pixels. */
async function render({ api, gameKey, outfits }) {
  const F = api === "legacy" ? window.FashionSouls.Figure : window.__fashionSouls.figure;
  // Fixed colours: the two pages may not be on the same theme (the old site follows the OS).
  const colours = {
    light: false, bg: "#0b0907", surface: "#120f0c", text: "#e8dfce", muted: "#b2a58e",
    line: "rgba(214, 186, 140, 0.2)", accent: "#dc9a55",
    mannequin: "rgba(236, 228, 216, 0.085)", mannequinSolid: "rgba(236, 228, 216, 0.16)",
    mannequinEdge: "rgba(236, 228, 216, 0.12)", shadow: "rgba(0, 0, 0, 0.6)", contact: "rgba(0, 0, 0, 0.55)",
    glow: [236, 228, 216, 0.04], floor: [255, 140, 60, 0.16],
  };
  const results = [];
  for (const outfit of outfits) {
    const scene = await F.compose(gameKey, outfit);
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 750;
    const ctx = canvas.getContext("2d");
    F.paint(ctx, scene, { x: 0, y: 0, width: 600, height: 750 }, { colours });
    const px = ctx.getImageData(0, 0, 600, 750).data;
    let hash = 2166136261;
    for (let i = 0; i < px.length; i++) hash = Math.imul(hash ^ px[i], 16777619);
    results.push({
      layers: scene.layers.map(({ slot, name, x, top, s, mirror, w, h, piece }) => ({
        slot, name, x, top, s, mirror, w, h, pw: piece.w, ph: piece.h,
      })),
      flags: { hat: scene.hat, bareHands: scene.bareHands, shortLegs: scene.shortLegs, bareLegs: scene.bareLegs },
      hash: hash >>> 0,
    });
  }
  return results;
}

const legacyServer = spawn("python3", ["-m", "http.server", String(LEGACY_PORT), "--bind", "127.0.0.1"], {
  cwd: ROOT,
  stdio: "ignore",
});
const vite = await createServer({ root: new URL("..", import.meta.url).pathname, server: { port: 0 }, logLevel: "error" });
await vite.listen();
const newUrl = vite.resolvedUrls.local[0];
const browser = await chromium.launch();
let failures = 0;

try {
  await new Promise((resolve) => setTimeout(resolve, 500));
  const legacyPage = await browser.newPage();
  const newPage = await browser.newPage();
  for (const gameKey of GAMES) {
    await legacyPage.goto(`http://127.0.0.1:${LEGACY_PORT}/${gameKey}.html`);
    await legacyPage.waitForFunction(() => window.FashionSouls?.Figure);
    await newPage.goto(newUrl);
    await newPage.waitForFunction(() => window.__fashionSouls);

    const outfits = outfitsFor(gameKey);
    const [old, ours] = await Promise.all([
      legacyPage.evaluate(render, { api: "legacy", gameKey, outfits }),
      newPage.evaluate(render, { api: "new", gameKey, outfits }),
    ]);
    let same = 0;
    outfits.forEach((outfit, i) => {
      const layoutMatch = JSON.stringify(old[i].layers) === JSON.stringify(ours[i].layers) &&
        JSON.stringify(old[i].flags) === JSON.stringify(ours[i].flags);
      const pixelsMatch = old[i].hash === ours[i].hash;
      if (layoutMatch && pixelsMatch) same++;
      else {
        failures++;
        console.log(`✗ ${gameKey} #${i} layout ${layoutMatch ? "ok" : "DIFFERS"}, pixels ${pixelsMatch ? "ok" : "DIFFER"}`);
        console.log("  outfit:", Object.values(outfit).map((e) => e.name).join(", "));
      }
    });
    console.log(`${same === outfits.length ? "✓" : "✗"} ${gameKey}: ${same}/${outfits.length} outfits identical`);
  }
} finally {
  await browser.close();
  await vite.close();
  legacyServer.kill();
}
process.exit(failures ? 1 : 0);
