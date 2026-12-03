# Fashion Souls: React rewrite

React 19 + Vite + TypeScript port of the site. It lives beside the vanilla site
(repo root) until it reaches parity; the live site is unchanged.

```bash
npm install
npm run dev        # http://localhost:5173/fashionsouls/
npm run check      # type-check + tests
npm run build      # static build in dist/, ready for GitHub Pages
```

`public/pages` is a symlink to the repo's `pages/` folder, so item data and
icons are shared with the old site, not copied.

## Layout

```
src/core/          framework-free logic, ported from assets/js/core.js
  games.ts           games, item types, outfit slots
  colour.ts          CIELAB conversion, CIE94-style distance, outfit-name colour words
  catalog.ts         Zod schema for item data, loading, icon and wiki URLs
  stats.ts           weights and equip-load rolls
  outfit.ts          outfit store: slots, locks, undo, persistence
  owned.ts presets.ts  owned pieces and saved looks
  stylist.ts         Complete the look, Shuffle, alternatives
  sets.ts            armour sets inferred from names
  share.ts           share links
  names.ts           "The Gilded Wanderer"
  search.ts          wardrobe search and colour matching (from browse.js)
src/figure/        the outfit figure, ported from assets/js/figure.js
  tuning.ts          proportions and size rules per game (metres)
  pixels.ts          shadow stripping, fragments, bounds, long axis, measurements (no DOM)
  pixels.worker.ts   runs the pixel work off the main thread
  prepare.ts         load, clean, orient, crop and measure an icon (canvas)
  compose.ts         lay an outfit out as positioned layers
  paint.ts           paint a scene, mannequin and light; hit testing
src/app/           React glue: store hooks, routing
src/components/    UI
```

Stores expose `subscribe` and `getSnapshot`, so components read them with
`useSyncExternalStore` (`useStore` in `src/app/hooks.ts`). Catalogs load
through React 19's `use()` inside `<Suspense>`.

## Tests

- `data.test.ts` validates every game's JSON against the schema, checks for
  duplicate names and checks every icon and HD image exists.
- `parity.test.ts` loads the old `assets/js/core.js` and checks the port gives
  identical results on every real item (colours, sets, names, Stylist, share
  links). Delete it when the old site goes.
- `figure/parity.test.ts` runs the old `figure.js` beside the port on real
  icons (decoded with sharp): pixel clean-up, measurements, sizing and the
  layout of random outfits must all match exactly.
- `stores.test.ts`, `logic.test.ts`, `colour.test.ts`: unit tests.

`npm run parity:figure [-- outfitsPerGame]` is the browser check for the
figure: it serves the old site and the new one, composes and paints the same
random outfits in Chromium, and compares every layer and every pixel. It needs
Playwright with Chromium installed (`npm i -g playwright && npx playwright
install chromium`), so it isn't in CI yet.

## Status

Ported: everything in `core.js` except the DOM helpers, theme and header chrome
(React replaces those); wardrobe search from `browse.js`; the outfit figure
(`figure.js`), pixel-identical to the old site. Tapping a body part on the
figure or in the slot list narrows the wardrobe to that part.

Not yet: studio tools (saved looks UI, export, Present mode, equip load),
item details, armour-set browsing, theme toggle, the home page, and the full
bonfire design. Routing is `?game=<key>` for now,
so GitHub Pages needs no rewrites.
