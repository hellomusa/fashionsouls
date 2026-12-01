#!/usr/bin/env python3
"""Generate every HTML page of the site from shared templates.

Run from anywhere:  python3 tools/build_pages.py
Edit the BRAND / GAMES constants or the templates below, then re-run.
Bump ASSET_VERSION whenever CSS or JS changes so browsers fetch the new files.
"""
import html
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSET_VERSION = "2.1.0"

BRAND = "Tincture"
TAGLINE = "Colour-matched fashion for FromSoftware games"

GAMES = [
    {"key": "eldenring", "title": "Elden Ring", "cover": "elden-ring",
     "blurb": "Find armour and weapons in matching colours for your Tarnished, from Limgrave to the Haligtree."},
    {"key": "bloodborne", "title": "Bloodborne", "cover": "bloodborne",
     "blurb": "Put together a hunter's look in coordinated colours, attire, trick weapons and firearms included."},
    {"key": "demonssouls", "title": "Demon's Souls", "cover": "demons-souls",
     "blurb": "Find armour and weapons in matching colours for your journey through Boletaria."},
    {"key": "ds1", "title": "Dark Souls Remastered", "short": "Dark Souls", "cover": "dark-souls",
     "blurb": "Find armour and weapons in matching colours for your Chosen Undead in Lordran."},
    {"key": "ds2", "title": "Dark Souls II", "cover": "dark-souls-2",
     "blurb": "Find armour and weapons in matching colours for your Bearer of the Curse in Drangleic."},
    {"key": "ds3", "title": "Dark Souls III", "cover": "dark-souls-3",
     "blurb": "Find armour and weapons in matching colours for your Ashen One in Lothric."},
]

MARK_SVG = (
    '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">'
    '<defs><clipPath id="{cid}"><path d="M16 3.2 27 6.9v8.3c0 6.9-4.6 11.6-11 13.9C9.6 26.8 5 22.1 5 15.2V6.9z"/></clipPath></defs>'
    '<path d="M2 2 30 30 30 2Z" clip-path="url(#{cid})" fill="currentColor"/>'
    '<path d="M16 3.2 27 6.9v8.3c0 6.9-4.6 11.6-11 13.9C9.6 26.8 5 22.1 5 15.2V6.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'
    "</svg>"
)

_mark_counter = [0]


def mark():
    _mark_counter[0] += 1
    return MARK_SVG.replace("{cid}", f"m{_mark_counter[0]}")


def item_count(key):
    with open(os.path.join(ROOT, "pages", key, "typed_items_for_web.json"), encoding="utf-8") as f:
        return len(json.load(f))


def e(text):
    return html.escape(text, quote=True)


def head(title, description, extra=""):
    _mark_counter[0] = 0
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{e(title)}</title>
  <meta name="description" content="{e(description)}">
  <meta property="og:site_name" content="{BRAND}">
  <meta property="og:title" content="{e(title)}">
  <meta property="og:description" content="{e(description)}">
  <meta property="og:type" content="website">
  <meta name="theme-color" content="#0f0e0d" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#f4f1eb" media="(prefers-color-scheme: light)">
  <link rel="icon" href="assets/brand/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="assets/brand/apple-touch-icon.png">
  <link rel="manifest" href="site.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Inter:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="assets/css/site.css?v={ASSET_VERSION}">
  <script src="assets/js/theme.js?v={ASSET_VERSION}"></script>{extra}
</head>
"""


THEME_BUTTON = """<button class="icon-btn" type="button" data-theme-toggle>
          <svg class="i-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>
          <svg class="i-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/></svg>
        </button>"""


def game_switcher(current):
    items = "".join(
        f'<a href="{g["key"]}.html"{" aria-current=\"page\"" if g["key"] == current["key"] else ""}>'
        f'<span>{e(g["title"])}</span><span class="menu-meta">{item_count(g["key"]):,}</span></a>'
        for g in GAMES
    )
    return f"""
      <details class="game-switch" data-menu>
        <summary><span class="game-switch-label">{e(current.get("short", current["title"]))}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
        </summary>
        <div class="menu" role="menu">{items}</div>
      </details>"""


def header(active="", game=None):
    def link(href, label, key):
        current = ' aria-current="page"' if key == active else ""
        return f'<a href="{href}"{current}>{label}</a>'

    switch = game_switcher(game) if game else ""
    return f"""<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="index.html" aria-label="{BRAND} home">{mark()}<span class="brand-name">{BRAND}</span></a>{switch}
      <nav class="site-nav" aria-label="Primary">
        {link("index.html", "Games", "home")}
        {link("about.html", "About", "about")}
      </nav>
      <div class="header-actions">
        {THEME_BUTTON}
      </div>
    </div>
  </header>
"""


FOOTER = f"""
  <footer class="site-footer">
    <div class="footer-inner">
      <a class="brand brand--small" href="index.html">{{mark}}<span class="brand-name">{BRAND}</span></a>
      <p class="footer-note">An unofficial fan project, not affiliated with FromSoftware, Bandai Namco or Sony Interactive Entertainment. Game names, artwork and item icons belong to their respective owners.</p>
      <nav class="footer-nav" aria-label="Footer"><a href="index.html">Games</a><a href="about.html">About</a></nav>
    </div>
  </footer>
"""


def footer():
    return FOOTER.replace("{mark}", mark())


def scripts(*names):
    return "".join(f'\n  <script src="assets/js/{n}.js?v={ASSET_VERSION}" defer></script>' for n in names)


def write(name, content):
    with open(os.path.join(ROOT, name), "w", encoding="utf-8", newline="\n") as f:
        f.write(content)
    print("wrote", name)


# ---------------------------------------------------------------- Home

def build_home():
    total = sum(item_count(g["key"]) for g in GAMES)
    cards = []
    for i, g in enumerate(GAMES):
        cover = f'resources/grid-images/{g["cover"]}-grid'
        cards.append(f"""
        <a class="game-card" href="{g["key"]}.html" style="--i:{i}">
          <div class="game-art">
            <img src="{cover}_placeholder.webp" data-animated="{cover}.webp" alt="" width="250" height="375" loading="{"eager" if i < 3 else "lazy"}" decoding="async">
          </div>
          <div class="game-meta">
            <h3>{e(g["title"])}</h3>
            <span>{item_count(g["key"]):,} items</span>
          </div>
        </a>""")

    body = f"""
  <main id="main" class="home">
    <section class="hero container">
      <p class="eyebrow">{e(TAGLINE)}</p>
      <h1 class="display">Find the colours<br>that belong together.</h1>
      <p class="lede">Search {total:,} armour pieces and weapons by colour, build an outfit one piece at a time, and export it as an image.</p>
    </section>

    <section class="container" aria-labelledby="games-title">
      <div class="section-head">
        <h2 id="games-title" class="section-title">Choose a game</h2>
      </div>
      <div class="game-grid">{"".join(cards)}
      </div>
    </section>

    <section class="container steps" aria-labelledby="how-title">
      <h2 id="how-title" class="section-title">How it works</h2>
      <ol class="step-list">
        <li><span class="step-num">I</span><h3>Pick a colour</h3><p>Choose any colour, or click a swatch on an item you like. Items are ranked by how close their palette is.</p></li>
        <li><span class="step-num">II</span><h3>Build the outfit</h3><p>Drag pieces onto your outfit, or press <kbd>+</kbd> on a card. Weapons and shields fill either hand.</p></li>
        <li><span class="step-num">III</span><h3>Export it</h3><p>Name the look, save it as a preset, and download a clean image to share.</p></li>
      </ol>
    </section>
  </main>
"""
    write("index.html",
          head(f"{BRAND} — {TAGLINE}",
               f"Search armour and weapons from Elden Ring, Bloodborne, Demon's Souls and Dark Souls I–III by colour, then build and export a matching outfit.")
          + header("home") + body + footer() + scripts("core", "home") + "\n</body>\n</html>\n")


# ---------------------------------------------------------------- Browse (one per game)

COLOUR_POPOVER = """
          <details class="colour-menu" data-menu>
            <summary class="btn btn--quiet colour-trigger" aria-label="Match by colour">
              <span class="colour-dot is-empty"></span>
              <span>Colour</span>
            </summary>
            <div class="popover colour-popover">
              <p class="popover-title">Match by colour</p>
              <div class="picker-row">
                <label class="native-picker" title="Open colour picker">
                  <input type="color" id="colourInput" value="#8c2f2a" aria-label="Colour picker">
                </label>
                <input type="text" id="hexInput" class="field hex-field" placeholder="#8C2F2A" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Hex colour">
              </div>
              <p class="popover-sub">Tinctures</p>
              <div class="swatch-grid" id="presetSwatches"></div>
            </div>
          </details>
          <button class="chip chip--colour" id="colourChip" type="button" hidden>
            <span class="colour-dot"></span><span class="chip-text"></span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>"""

TUNE_POPOVER = """
          <details class="tune-menu" data-menu>
            <summary class="btn btn--quiet" aria-label="Display and matching options">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>
              <span class="hide-sm">Tune</span>
            </summary>
            <div class="popover tune-popover">
              <div class="range">
                <div class="range-head"><label for="weightRange">Accent influence</label><output id="weightOut"></output></div>
                <input type="range" id="weightRange" min="0" max="1" step="0.05">
                <p class="range-hint">How much an item's secondary colours count compared with its main colour.</p>
              </div>
              <div class="range">
                <div class="range-head"><label for="toleranceRange">Match tolerance</label><output id="toleranceOut"></output></div>
                <input type="range" id="toleranceRange" min="4" max="30" step="1">
                <p class="range-hint">Higher shows looser matches.</p>
              </div>
              <div class="range">
                <div class="range-head"><label for="sizeRange">Card size</label><output id="sizeOut"></output></div>
                <input type="range" id="sizeRange" min="110" max="240" step="10">
              </div>
              <button class="btn btn--text" type="button" id="resetTune">Reset to defaults</button>
            </div>
          </details>"""


def build_browse(g):
    count = item_count(g["key"])
    body = f"""
  <main id="main" class="browse" data-game="{g["key"]}">
    <div class="browse-layout container container--wide">
      <section class="browse-main" aria-labelledby="page-title">
        <div class="browse-head">
          <div>
            <p class="eyebrow">Wardrobe</p>
            <h1 id="page-title" class="page-title">{e(g["title"])}</h1>
          </div>
          <p class="result-count" id="resultCount" aria-live="polite">{count:,} items</p>
        </div>

        <div class="toolbar" role="search">
          <div class="search-field">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
            <input type="search" id="searchInput" placeholder="Search {count:,} items" autocomplete="off" spellcheck="false" aria-label="Search items by name">
            <kbd class="hide-sm" aria-hidden="true">/</kbd>
          </div>{COLOUR_POPOVER}{TUNE_POPOVER}
        </div>

        <div class="chip-row" id="typeChips" role="group" aria-label="Filter by slot"></div>

        <div class="item-grid" id="grid">
          <p class="grid-status">Loading items…</p>
        </div>
      </section>

      <aside class="outfit-panel" id="outfitPanel" aria-label="Current outfit"></aside>
    </div>

    <button class="outfit-bar" id="outfitBar" type="button" aria-controls="outfitPanel" aria-expanded="false"></button>
    <div class="sheet-backdrop" id="sheetBackdrop"></div>

    <dialog class="dialog item-dialog" id="itemDialog" aria-labelledby="itemDialogTitle"></dialog>
  </main>
"""
    write(f'{g["key"]}.html',
          head(f'{g["title"]} wardrobe — {BRAND}', g["blurb"])
          + header("", g) + body + scripts("core", "browse") + "\n</body>\n</html>\n")


# ---------------------------------------------------------------- Outfit studio (one per game)

def build_studio(g):
    body = f"""
  <main id="main" class="studio container" data-game="{g["key"]}">
    <div class="studio-head">
      <a class="back-link" href="{g["key"]}.html">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>
        Back to {e(g.get("short", g["title"]))} wardrobe
      </a>
      <div class="studio-title-row">
        <div class="studio-title">
          <p class="eyebrow">{e(g["title"])} · Outfit</p>
          <input class="outfit-name" id="outfitName" type="text" maxlength="60" placeholder="Untitled outfit" aria-label="Outfit name" autocomplete="off">
        </div>
        <div class="studio-actions">
          <a class="btn" href="{g["key"]}-3d.html">View in 3D</a>
          <button class="btn" type="button" id="savePreset">Save preset</button>
          <button class="btn btn--primary" type="button" id="exportPng">Export image</button>
        </div>
      </div>
    </div>

    <div class="studio-layout">
      <section class="board-wrap" aria-label="Outfit slots">
        <div class="board" id="board"></div>
        <div class="board-palette" id="boardPalette"></div>
      </section>
      <aside class="presets" aria-labelledby="presets-title">
        <div class="presets-head">
          <h2 id="presets-title" class="panel-title">Presets</h2>
          <span class="muted" id="presetCount"></span>
        </div>
        <div class="preset-list" id="presetList"></div>
      </aside>
    </div>

    <dialog class="dialog picker-dialog" id="pickerDialog" aria-labelledby="pickerTitle"></dialog>
  </main>
"""
    write(f'{g["key"]}-outfit.html',
          head(f'{g["title"]} outfit — {BRAND}',
               f'Build, save and export a {g["title"]} outfit with {BRAND}.')
          + header("", g) + body + footer() + scripts("core", "studio") + "\n</body>\n</html>\n")


# ---------------------------------------------------------------- 3D fitting room (one per game)

def build_fitting(g):
    body = f"""
  <main id="main" class="fitting" data-game="{g["key"]}">
    <div class="viewport" id="viewport" aria-label="3D view of the outfit. Drag to rotate, scroll or pinch to zoom."></div>
    <div class="fit-tip" id="fitTip" hidden></div>

    <div class="fit-overlay fit-overlay--top">
      <a class="back-link" href="{g["key"]}-outfit.html">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>
        Back to outfit
      </a>
      <p class="eyebrow">{e(g["title"])} · Fitting room</p>
      <h1 class="fit-title" id="fitName">Outfit</h1>
      <ul class="fit-legend" id="fitLegend"></ul>
    </div>

    <p class="fit-status" id="fitStatus">Preparing the fitting room…</p>

    <div class="fit-controls" role="toolbar" aria-label="View controls">
      <button class="fit-btn" type="button" id="fitRotate" aria-pressed="true" title="Turntable">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 01-14.3 4.9M4 12a8 8 0 0114.3-4.9"/><path d="M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3"/></svg>
        <span>Turntable</span>
      </button>
      <button class="fit-btn" type="button" id="fitReset" title="Reset view">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.8L3 8"/><path d="M3 3v5h5"/></svg>
        <span>Reset</span>
      </button>
      <button class="fit-btn" type="button" id="fitShot" title="Save snapshot">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
        <span>Snapshot</span>
      </button>
    </div>

    <p class="fit-note">Shapes are reconstructed from each item's icon, so the overall form is approximate.</p>
  </main>
"""
    write(f'{g["key"]}-3d.html',
          head(f'{g["title"]} fitting room — {BRAND}', f'See your {g["title"]} outfit in 3D on a mannequin.')
          + header("", g) + body + scripts("core")
          + f'\n  <script type="module" src="assets/js/fitting.js?v={ASSET_VERSION}"></script>' + "\n</body>\n</html>\n")


# ---------------------------------------------------------------- About

def build_about():
    body = f"""
  <main id="main" class="prose-page container container--narrow">
    <p class="eyebrow">About</p>
    <h1 class="display display--md">A wardrobe sorted by colour.</h1>
    <p class="lede">FromSoftware games have thousands of armour pieces and weapons, and the in-game menus don't help you match them. {BRAND} lets you search every piece by colour, so you can build a coherent look in a few minutes.</p>

    <div class="prose">
      <h2>How matching works</h2>
      <p>Each item's icon was analysed in advance to find one main colour and two accent colours. When you pick a colour, every item is scored by how close those colours are in <em>CIELAB</em>, a colour space designed around human perception. Brightness is deliberately weighted down, so a pale crimson still matches a deep one.</p>
      <ul>
        <li><strong>Accent influence</strong> sets how much the two accent colours count against the main one. Turn it up to find items with just a trim in your colour.</li>
        <li><strong>Match tolerance</strong> sets how far a colour can drift before an item is hidden.</li>
      </ul>
      <p>The icons are pre-rendered and often darker than the item looks in game, so treat the results as a shortlist rather than a final answer.</p>

      <h2>Using the wardrobe</h2>
      <ul>
        <li>Click a swatch under any item to search by that colour.</li>
        <li>Click an item to see its palette and add it to your outfit, or press <kbd>+</kbd> on the card. On desktop you can also drag cards onto a slot.</li>
        <li>Click an empty slot in your outfit to show only items for that slot.</li>
        <li>Press <kbd>/</kbd> to jump to the search box.</li>
      </ul>

      <h2>Outfits and presets</h2>
      <p>Each game keeps its own outfit and presets, saved in your browser. Nothing is sent to a server. Open the outfit page to rename your look, swap pieces for close colour matches, save presets and export a PNG.</p>

      <h2>Credits</h2>
      <p class="credits">{BRAND} is based on the open-source <a href="https://github.com/jadepilled/souls-fashion" rel="noopener">souls.fashion</a> project by psyopgirl, which provided the original item data and colour extraction, licensed under <a href="https://creativecommons.org/licenses/by-nc/4.0/" rel="noopener license">CC BY-NC 4.0</a>. This version has been modified and redesigned, and it is shared under the same license for non-commercial use.</p>
    </div>
  </main>
"""
    write("about.html",
          head(f"About — {BRAND}", f"How {BRAND} matches FromSoftware armour and weapons by colour, and how to build and export outfits.")
          + header("about") + body + footer() + scripts("core") + "\n</body>\n</html>\n")


def build_404():
    body = f"""
  <main id="main" class="prose-page container container--narrow empty-page">
    <p class="eyebrow">404</p>
    <h1 class="display display--md">This path leads nowhere.</h1>
    <p class="lede">The page you were looking for doesn't exist or has moved.</p>
    <p><a class="btn btn--primary" href="index.html">Back to the games</a></p>
  </main>
"""
    write("404.html", head(f"Not found — {BRAND}", "Page not found.") + header() + body + footer() + scripts("core") + "\n</body>\n</html>\n")


if __name__ == "__main__":
    build_home()
    build_about()
    build_404()
    for game in GAMES:
        build_browse(game)
        build_studio(game)
        build_fitting(game)
