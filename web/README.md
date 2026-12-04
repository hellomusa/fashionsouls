# Fashion Souls

A dressing room for FromSoftware games. Pick armour and weapons from 3,317 pieces
across Elden Ring, Bloodborne, Demon's Souls and Dark Souls 1–3. See them worn on
a figure, find pieces that match by colour, and save, share or export the look.

React 19 · TypeScript · Vite · Zod · Vitest · Playwright · GitHub Actions · GitHub Pages

![The dressing room: a figure in Lothric Knight armour beside a wardrobe sorted by colour match](docs/room.jpg)

| Home | Phone |
| --- | --- |
| ![Home page with a rotating showcase of looks](docs/home.jpg) | ![The dressing room on a phone](docs/phone.jpg) |

## What it does

- **Try pieces on.** Tap a piece to wear it. On desktop, resting the pointer on a card
  previews it on the figure. Pick a body part to narrow the wardrobe to it, then use
  ← → to step through the options.
- **Match by colour.** Every piece has a main colour and accent colours. Results are
  ranked by CIE94 distance in CIELAB space, so "close" means close to the eye, not
  close in RGB. "Goes with outfit" ranks pieces by how well they suit what's
  already worn.
- **Style.** Shuffle (keeps locked pieces), Complete (fills empty slots with the
  closest matches), whole armour sets inferred from item names, an owned-pieces
  filter, and equip-load rolls from each game's weights.
- **Keep and share.** Bookmark a look and it waits in the Saved tab, drawn on a small
  figure. Saved looks and owned pieces stay in localStorage, with undo
  throughout. Share links carry readable names (`?head=Alva+Helm&…`). Looks export
  as 4:5 post or 9:16 story images, and Present mode is a full-screen view for
  screen recording.

No account, no backend, no tracking. It's a static site.

## Engineering notes

- **The figure is drawn on a canvas from the item icons.** Each icon's background and
  shadow is removed, its parts and long axis are measured, and it's sized in metres
  against per-game body proportions. The pixel work runs in a Web Worker.
  (`src/figure/`)
- **Verified port.** This is a rewrite of a vanilla-JS site. Parity tests load the old
  scripts in jsdom and check the port gives identical results on every real item:
  colours, sets, names, the stylist and share links. A Playwright script paints
  the same random outfits with the old and new figure code in Chromium and compares
  every pixel: 150 of 150 identical.
- **State.** Framework-free stores (`subscribe`/`getSnapshot`) are read with
  `useSyncExternalStore`. Catalogs load through React 19's `use()` inside Suspense.
  Each room has one reducer for view state, and wardrobe filters stay in the URL.
- **Fast with a thousand cards.** Filtering uses `useDeferredValue`, and cards are
  memoised with one delegated click handler. The grid renders the first screen at
  once and the rest a chunk per frame.
- **Static, with real URLs.** A small Vite plugin writes one HTML file per route
  (`ds3.html`, `about.html`, …), each with its own title and Open Graph tags. Old
  links and link previews keep working on GitHub Pages without rewrites.
- **Data is validated.** Zod schemas check item JSON at load time and drop bad
  entries rather than failing. A test checks every icon referenced by the data
  exists.

## Development

```bash
npm install
npm run dev        # http://localhost:5173/fashionsouls/
npm run check      # type-check + unit tests
npm run build      # static site in dist/
npm run e2e        # Playwright against the built site, desktop and phone
```

Item data and icons live in the repo's `pages/` folder; `public/pages` links to it.

```
src/core/      framework-free logic: games, colour science, catalog schema,
               outfit/owned/preset stores, stylist, sets, share links, search
src/figure/    preparing icons (worker), laying out and painting the figure
src/app/       shell: routing, header, per-page meta, store hooks
src/features/  home, dressing room (stage, wardrobe, details, dialog,
               Present mode, export), about
src/ui/        icons, toasts, menus, theme, embers
build/         Vite plugin that writes the per-route HTML files
e2e/           Playwright tests
```

## Tests

- **Unit and data** (Vitest, 140 tests): schema checks on every game's data, store
  and stylist logic, colour maths.
- **Parity** (Vitest): the port compared with the original scripts on all real data.
- **End to end** (Playwright, desktop and phone): wearing pieces, filters and URL
  state, colour matching, details, shuffle and undo, sets, saved looks, share
  links, keyboard shortcuts, Present mode, and old URLs forwarding.

CI runs all of it on every push (`.github/workflows/web.yml`), and each push to
`main` that passes is published to GitHub Pages. `deploy.yml` redeploys by hand.

Built with an AI-assisted workflow (Claude Code).
