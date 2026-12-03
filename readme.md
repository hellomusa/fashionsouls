# Fashion Souls

Colour-matched fashion for FromSoftware games. Search armour and weapons from Elden Ring, Bloodborne, Demon's Souls and Dark Souls I–III by colour, build an outfit, and export it as an image.

## How it works

It's a static site: plain HTML, CSS and JavaScript with no build step needed to deploy.

- **Item data** lives in `pages/<game>/typed_items_for_web.json`. Each item has a name, icon path, slot type, an optional wiki link, one main colour and two accent colours.
- **Icons** are in `pages/<game>/icons/<Type>/`.
- **Colour matching** (`assets/js/core.js`) converts colours to CIELAB and scores items with a CIE94-style distance, with lightness weighted down. The score blends the main colour with the closer of the two accents.
- **Outfits and presets** are stored per game in `localStorage`. Nothing is sent to a server.
- **Outfit figure** (`assets/js/figure.js`) pieces the item icons together into one dressed figure. It strips each icon's baked-in drop shadow, measures the silhouette (sleeve ends, collar, finger direction, a weapon's long axis), lays pieces out on a ~1.8 m figure using per-game proportions, and paints them with consistent shadows. A faint mannequin fills empty slots.
- **Styling tools** (`Stylist` in `assets/js/core.js`) power *Surprise me*, *Complete the look* and *Shuffle*: each slot is ranked by colour distance to the rest of the outfit, and shuffles pick randomly among the closest matches so results stay coherent.
- **Where to find:** every item links to its wiki page (Fextralife, or Fandom for Bloodborne). Dark Souls and Demon's Souls links aren't in the data, so they're built from the item name (`wikiUrl` in `core.js`). Owned pieces are stored per game in `localStorage`.
- **Armour sets** (`armourSets` in `core.js`) are found from item names ("Alva Helm / Alva Armor …", "Helm of Favor / Armor of Favor …"); a set needs three of the four armour slots. About 370 sets across the six games.
- **Export** renders a 4:5 post card or a 9:16 story (inside TikTok/Reels safe zones); on phones images go to the share sheet. **Present mode** is a full-screen, chrome-free view for screen recording.
- **High-res art** lives in `pages/<game>/hd/` (400 px WebP) and is used by the figure, item details and export; the grid keeps the 200 px icons. See below for how it's built.
- **Design notes:** `docs/design-notes.md` is the bonfire design system: principles, palette, type, motifs, motion and voice.
- **Figure notes:** `docs/figure-notes.md` documents every figure rule, the reasoning, audits and history; `tools/qa/` has the checks.
- **Export** draws the figure, the piece list and the palette onto a `<canvas>` and downloads a 1080×1350 PNG.

```
assets/css/site.css      all styles (light + dark themes)
assets/js/theme.js       sets the theme before first paint
assets/js/core.js        config, colour maths, data loading, outfit storage, DOM helpers
assets/js/browse.js      dressing room: the wardrobe grid, filters, colour search, item details (<game>.html)
assets/js/figure.js      composes item icons into a dressed figure (both pages)
assets/js/studio.js      dressing room: the figure, body parts, tools, saved looks, share, export, present
                         (<game>-outfit.html only forwards old links to <game>.html)
assets/js/home.js        home page cover animation
tools/build_pages.py     generates every .html page from shared templates
```

## Editing pages

The HTML files are generated. Edit `tools/build_pages.py` (brand name, game list, page templates), then run:

```bash
python3 tools/build_pages.py
```

Bump `ASSET_VERSION` in that script whenever you change CSS or JS, so browsers pick up the new files.

## Equipment stats

`tools/fetch_stats.py` writes `pages/<game>/stats.json` (item name → weight, plus weapon requirements). Only bare numbers are taken; wiki pages are never scraped by this project.

| Game | Source | Coverage |
|---|---|---|
| Elden Ring | [Elden Ring API](https://eldenring.fanapis.com): **no licence**, and its own README says its data is scraped. Kept because weights and requirements are game facts, credited; replace it if a licensed source appears | armour 547/708, weapons 302/396, shields 69/77 (no DLC) |
| Dark Souls III | [DS3 Armor Calc](https://github.com/oureuphoriant/DS3_Armor_Calc) (MIT) | armour 256/360; 257 of 258 pieces agree with a second source |

Fill gaps in `pages/<game>/stats-manual.json` (same shape; it overrides fetched values). Games without a `stats.json` simply don't show weight.

## High-res icons

`tools/build_hd_icons.py` builds `pages/<game>/hd/`:

```bash
python3 tools/build_hd_icons.py originals
```

That extracts the original renders still in this repository's git history: 1024 px for Elden Ring and 512 px for Dark Souls III. It needs only Pillow.

```bash
python3 tools/build_hd_icons.py upscale realesr-general-x4v3.pth
```

That upscales every icon that has no original 4× with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) (BSD-3), then downsamples to 400 px. It needs `torch` and `spandrel`. The compact `realesr-general-x4v3` model runs at about a second per icon on a CPU. Existing files are skipped, so it's safe to re-run after adding items.

## Running locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploying

Any static host works (GitHub Pages, Netlify, Cloudflare Pages). `netlify.toml` and `_headers` hold security and caching headers for Netlify-style hosts. To use a custom domain on GitHub Pages, add a `CNAME` file containing it.

## Credits and license

Based on [souls.fashion](https://github.com/jadepilled/souls-fashion) by psyopgirl, which provided the original item data and colour extraction. Licensed under [CC BY-NC 4.0](LICENSE): you may adapt and share it for non-commercial purposes with attribution.

An unofficial fan project, not affiliated with FromSoftware, Bandai Namco or Sony Interactive Entertainment. Game names, artwork and item icons belong to their respective owners.
