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
ASSET_VERSION = "4.1.0"

BRAND = "Fashion Souls"
TAGLINE = "Colour-matched armour for Elden Ring, Dark Souls and Bloodborne"
# Where the site is hosted. Link previews (og:image) need an absolute URL.
# Switch to https:// once HTTPS is enforced for the domain.
SITE_URL = "http://www.hellomusa.com/fashionsouls/"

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
  <meta property="og:image" content="{SITE_URL}assets/brand/og.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="An armoured figure beside the words Find armour that matches.">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#0f0e0d" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#f4f1eb" media="(prefers-color-scheme: light)">
  <link rel="icon" href="assets/brand/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="favicon.ico" sizes="32x32">
  <link rel="apple-touch-icon" href="assets/brand/apple-touch-icon.png">
  <link rel="manifest" href="site.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500&family=Cormorant+SC:wght@600&family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=swap">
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
        {link("index.html", "Games", "home").replace("<a ", "<a class=\"nav-home\" ", 1)}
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
      <p class="footer-note">An unofficial fan project, not affiliated with FromSoftware, Bandai Namco or Sony Interactive Entertainment. Names, art and icons belong to their owners.</p>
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
            <h3 class="game-name">{e(g.get("short", g["title"]))}</h3>
            <span class="game-count">{item_count(g["key"]):,} pieces</span>
          </div>
        </a>""")

    body = f"""
  <main id="main" class="home">
    <section class="hero container" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">Elden Ring · Dark Souls · Bloodborne</p>
        <h1 id="hero-title" class="display">Find armour that matches.</h1>
        <p class="lede">Pick a colour and see every helm, robe and blade that fits it. Try the look on, then share it.</p>
        <nav class="hero-games" aria-labelledby="hero-games-label">
          <p class="label" id="hero-games-label">Choose a game</p>
          <ul>{"".join(f'<li><a class="btn" href="{g["key"]}.html">{e(g.get("short", g["title"]))}</a></li>' for g in GAMES)}</ul>
        </nav>
        <p class="hero-alt">or <button class="text-link" type="button" id="heroSurprise">surprise me</button></p>
        <p class="hero-facts">{total:,} pieces · free · no account</p>
      </div>

      <figure class="showcase" id="showcase" aria-label="Example outfits">
        <div class="showcase-stage" id="showcaseStage" data-embers="14"></div>
        <figcaption class="showcase-caption">
          <div class="showcase-text">
            <span class="label" id="showcaseGame"></span>
            <span class="showcase-name" id="showcaseName"></span>
          </div>
          <div class="showcase-nav">
            <button class="icon-btn" type="button" id="showcasePrev" aria-label="Previous look">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>
            </button>
            <span class="showcase-count" id="showcaseCount" aria-live="polite"></span>
            <button class="icon-btn" type="button" id="showcaseNext" aria-label="Next look">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>
        </figcaption>
        <div class="showcase-foot">
          <div class="showcase-palette" id="showcasePalette" aria-label="Palette"></div>
          <a class="text-link" id="showcaseTry" href="#">Wear this look</a>
        </div>
      </figure>
    </section>

    <section class="section container" id="colours" aria-labelledby="colours-title">
      <header class="section-head">
        <div>
          <p class="eyebrow">Sorted by colour</p>
          <h2 id="colours-title" class="section-title">Pick a colour. See what matches.</h2>
        </div>
        <div class="tincture-tabs" id="tinctureTabs" role="tablist" aria-label="Colours"></div>
      </header>
      <div class="match-grid" id="matchGrid" aria-live="polite"></div>
    </section>

    <section class="section container" id="games" aria-labelledby="games-title">
      <header class="section-head">
        <div>
          <p class="eyebrow">Six games</p>
          <h2 id="games-title" class="section-title">Choose a game</h2>
        </div>
        <p class="section-aside" id="gamesNote">{total:,} pieces in all</p>
      </header>
      <div class="game-grid">{"".join(cards)}
      </div>
    </section>

    <section class="section container" aria-labelledby="how-title">
      <header class="section-head">
        <div>
          <p class="eyebrow">How it works</p>
          <h2 id="how-title" class="section-title">Three steps to a look</h2>
        </div>
      </header>
      <ol class="steps">
        <li><span class="step-num">I</span><h3>Pick a colour</h3><p>Choose a hue, or take one from any piece you like. Everything is ranked by how close it comes.</p></li>
        <li><span class="step-num">II</span><h3>Try it on</h3><p>Add pieces one by one, or let the rest fall into place. Shuffle whatever you haven't locked.</p></li>
        <li><span class="step-num">III</span><h3>Keep it</h3><p>Name the look, save it, export a card to share, and see where to find each piece.</p></li>
      </ol>
    </section>
  </main>
"""
    write("index.html",
          head(f"{BRAND}: colour-matched armour for Elden Ring, Dark Souls and Bloodborne",
               f"Search armour and weapons from Elden Ring, Bloodborne, Demon's Souls and Dark Souls I–III by colour, then build and export a matching outfit.")
          + header("home") + body + footer() + scripts("core", "figure", "home", "embers") + "\n</body>\n</html>\n")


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
              <button class="btn btn--text" type="button" id="resetTune">Reset</button>
            </div>
          </details>"""


def build_browse(g):
    count = item_count(g["key"])
    body = f"""
  <main id="main" class="browse" data-game="{g["key"]}">
    <div class="browse-layout container container--wide">
      <section class="browse-main" aria-labelledby="page-title">
        <header class="browse-head">
          <h1 id="page-title" class="page-title page-title--tool">{e(g["title"])}</h1>
          <p class="result-count" id="resultCount" aria-live="polite">{count:,} pieces</p>
        </header>

        <p class="hint" id="intro" hidden>
          <span>Pick a colour, or take one from any piece. Use <kbd>+</kbd> to try it on.</span>
          <button class="hint-close" type="button" id="introClose" aria-label="Dismiss tip">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
        </p>

        <div class="toolbar" role="search">
          <div class="search-field">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
            <input type="search" id="searchInput" placeholder="Search by name" autocomplete="off" spellcheck="false" aria-label="Search pieces by name">
            <kbd class="hide-sm" aria-hidden="true">/</kbd>
          </div>{COLOUR_POPOVER}{TUNE_POPOVER}
        </div>

        <div class="chip-row" id="typeChips" role="group" aria-label="Filter by slot"></div>

        <div class="item-grid" id="grid">
          <p class="grid-status">Kindling…</p>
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
          + header("", g) + body + scripts("core", "figure", "browse") + "\n</body>\n</html>\n")


# ---------------------------------------------------------------- Outfit studio (one per game)

def build_studio(g):
    body = f"""
  <main id="main" class="studio container" data-game="{g["key"]}">
    <div class="studio-head">
      <a class="back-link" href="{g["key"]}.html">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>
        Wardrobe
      </a>
      <div class="studio-title-row">
        <div class="studio-title">
          <p class="eyebrow">{e(g["title"])} · Outfit</p>
          <input class="outfit-name" id="outfitName" type="text" maxlength="60" placeholder="Untitled outfit" aria-label="Outfit name" autocomplete="off">
          <p class="name-hint" id="nameHint" hidden>Named for its colours. Type to rename.</p>
        </div>
        <div class="studio-actions">
          <button class="btn" type="button" id="savePreset">Save</button>
          <button class="btn" type="button" id="shareLook">Share</button>
          <details class="export-menu" id="exportMenu" data-menu>
            <summary class="btn btn--primary" id="exportPng">Export</summary>
            <div class="popover export-popover" role="menu">
              <button class="export-option" type="button" role="menuitem" data-format="post">
                <span class="export-shape export-shape--post" aria-hidden="true"></span>
                <span><strong>Post</strong><span class="muted">4:5 card with every piece listed</span></span>
              </button>
              <button class="export-option" type="button" role="menuitem" data-format="story">
                <span class="export-shape export-shape--story" aria-hidden="true"></span>
                <span><strong>Story</strong><span class="muted">9:16 for TikTok, Reels and Stories</span></span>
              </button>
            </div>
          </details>
        </div>
      </div>
    </div>

    <div class="studio-layout">
      <section class="stage-card" aria-label="Outfit preview">
        <div class="stage-toolbar" role="toolbar" aria-label="Styling tools">
          <button class="tool" type="button" id="toolComplete" title="Fill empty slots with the closest colour matches">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l1.6 4.4 4.4 1.6-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6z"/><path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>
            <span>Complete</span>
          </button>
          <button class="tool" type="button" id="toolShuffle" title="Re-roll unlocked pieces in matching colours (S)">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.1" fill="currentColor"/><circle cx="15" cy="15" r="1.1" fill="currentColor"/><circle cx="15" cy="9" r="1.1" fill="currentColor"/><circle cx="9" cy="15" r="1.1" fill="currentColor"/></svg>
            <span>Shuffle</span>
          </button>
          <label class="own-toggle tool-switch" title="Complete and Shuffle only use pieces you've marked as owned">
            <input type="checkbox" id="ownedOnly">
            <span class="own-box" aria-hidden="true"></span>
            <span>Owned only</span>
          </label>
          <span class="tool-spacer"></span>
          <button class="tool" type="button" id="toolPresent" title="Full screen, nothing else on it. Tap to shuffle; good for screen recording (P)">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
            <span>Present</span>
          </button>
          <button class="tool tool--icon" type="button" id="toolUndo" title="Undo (Ctrl+Z)" aria-label="Undo" disabled>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H14a5.5 5.5 0 010 11h-3"/></svg>
          </button>
        </div>
        <div class="stage" id="stage">
          <p class="stage-empty" id="stageEmpty">Nothing equipped. Click the figure to begin.</p>
          <div class="stage-tip" id="stageTip" hidden></div>
        </div>
        <div class="board-palette" id="boardPalette"></div>
      </section>
      <aside class="studio-side">
        <section class="side-panel" aria-labelledby="pieces-title">
          <div class="presets-head">
            <h2 id="pieces-title" class="panel-title">Equipment</h2>
            <span class="muted" id="pieceCount"></span>
            <span class="panel-meta" id="ownedCount"></span>
          </div>
          <ul class="slot-list" id="pieceList"></ul>
          <div class="load" id="loadPanel" hidden>
            <div class="load-row">
              <span class="label">Weight</span>
              <span class="load-total" id="loadTotal"></span>
            </div>
            <div class="load-row">
              <label class="label" for="maxLoad">Max equip load</label>
              <input class="field load-input" id="maxLoad" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="72.5" aria-describedby="loadRoll">
            </div>
            <div class="load-bar" id="loadBar" hidden><span></span></div>
            <p class="load-roll" id="loadRoll" aria-live="polite"></p>
          </div>
        </section>
        <section class="side-panel presets" aria-labelledby="presets-title">
          <div class="presets-head">
            <h2 id="presets-title" class="panel-title">Saved looks</h2>
            <span class="muted" id="presetCount"></span>
          </div>
          <div class="preset-list" id="presetList"></div>
        </section>
      </aside>
    </div>

    <dialog class="dialog picker-dialog" id="pickerDialog" aria-labelledby="pickerTitle"></dialog>
  </main>
"""
    write(f'{g["key"]}-outfit.html',
          head(f'{g["title"]} outfit — {BRAND}',
               f'Build, save and export a {g["title"]} outfit with {BRAND}.')
          + header("", g) + body + footer() + scripts("core", "figure", "studio") + "\n</body>\n</html>\n")


# ---------------------------------------------------------------- About

def build_about():
    body = f"""
  <main id="main" class="prose-page container container--narrow">
    <p class="eyebrow">About</p>
    <h1 class="display display--md">A wardrobe sorted by colour.</h1>
    <p class="lede">The games have thousands of armour pieces and weapons, and no way to match them. {BRAND} sorts every one by colour, so a coherent look takes minutes instead of an evening.</p>

    <div class="prose">
      <h2>How matching works</h2>
      <p>Each item's icon was read in advance for one main colour and two accents. When you pick a colour, every item is scored by how close those colours sit in <em>CIELAB</em>, a space built around how people see colour. Brightness counts for less, so a pale crimson still finds a deep one.</p>
      <ul>
        <li><strong>Accent influence</strong>: how much the accents count against the main colour. Raise it to find pieces with just a trim in your colour.</li>
        <li><strong>Match tolerance</strong>: how far a colour may drift before a piece is hidden.</li>
      </ul>
      <p>Icons are often darker than the item in game. Treat results as a shortlist.</p>

      <h2>Trying things on</h2>
      <ul>
        <li>Click a swatch under any piece to search by that colour.</li>
        <li><strong>Sets</strong> shows every game's armour sets; tap one to wear the whole set (your weapons stay). With a colour chosen, sets are ranked by how well the whole set matches.</li>
        <li>Press <kbd>+</kbd> to try a piece on, or click it for its palette, what pairs with it, and its wiki page.</li>
        <li><strong>Surprise me</strong> builds a whole outfit around one random piece. <strong>Complete the look</strong> fills the gaps in yours. <strong>Shuffle</strong> re-rolls whatever you haven't locked. With <strong>Owned only</strong> on, or the wardrobe's Owned filter, they only use pieces you have.</li>
        <li>Every piece links to <strong>where to find</strong> it on the game's wiki. Mark the ones you have with the lozenge in a card's corner (in Sets it marks the whole set); <strong>Owned</strong> filters to them, and the outfit page lists what's left to gather.</li>
        <li><kbd>/</kbd> searches, <kbd>S</kbd> shuffles, <kbd>Ctrl</kbd> <kbd>Z</kbd> undoes.</li>
      </ul>

      <h2>Sharing</h2>
      <p><strong>Share</strong> on the outfit page copies a link to the look (on phones it opens the share sheet). Whoever opens it sees the same pieces and name, and their own outfit can be restored with Undo.</p>

      <h2>Recording and posting</h2>
      <p><strong>Export</strong> makes a 4:5 post card with every piece listed, or a 9:16 story sized for TikTok, Reels and Stories, with the name and outfit kept clear of the apps' buttons and captions. On a phone it goes straight to the share sheet.</p>
      <p><strong>Present</strong> fills the screen with nothing but the outfit, its name and palette. Tap to shuffle, swipe down (or press Esc) to leave. It's made for screen recording.</p>

      <h2>The figure</h2>
      <p>The outfit page sets the icons on a single figure. Each one is cut from its rendered shadow, measured (where a sleeve ends, where the collar sits, which way a gauntlet points) and placed on a body about 1.8 m tall. Every icon was drawn from its own angle, so expect the odd piece not to line up.</p>
      <p>The figure uses high-resolution art: original renders for Elden Ring and Dark Souls III, and Real-ESRGAN upscales for the rest.</p>

      <h2>Weight</h2>
      <p>For Elden Ring and Dark Souls III the outfit page totals your equipment's weight. Enter your max equip load to see your roll: light under 30%, medium under 70%, heavy up to 100%. Pieces without data are counted as unknown rather than guessed. Weapon requirements appear in a weapon's details in Elden Ring.</p>
      <p>Weights come from community data: for Elden Ring, the fan-run <a href="https://eldenring.fanapis.com" rel="noopener">Elden Ring API</a> (base game only, so Shadow of the Erdtree pieces are unknown); for Dark Souls III, <a href="https://github.com/oureuphoriant/DS3_Armor_Calc" rel="noopener">DS3 Armor Calc</a> (MIT). Only the numbers are used. The other games have no usable dataset yet.</p>

      <h2>Your looks</h2>
      <p>Outfits and saved looks live in your browser, one set per game. Nothing is sent anywhere.</p>

      <h2>Credits</h2>
      <p class="credits">{BRAND} is based on the open-source <a href="https://github.com/jadepilled/souls-fashion" rel="noopener">souls.fashion</a> by psyopgirl, which provided the original item data and colour extraction, under <a href="https://creativecommons.org/licenses/by-nc/4.0/" rel="noopener license">CC BY-NC 4.0</a>. This version has been changed and redesigned, and is shared under the same licence for non-commercial use.</p>
    </div>
  </main>
"""
    write("about.html",
          head(f"About — {BRAND}", f"How {BRAND} matches FromSoftware armour and weapons by colour, and how to build and export outfits.")
          + header("about") + body + footer() + scripts("core") + "\n</body>\n</html>\n")


def build_404():
    body = f"""
  <main id="main" class="prose-page container container--narrow empty-page" data-embers="18">
    <h1 class="display display--md">You have strayed.</h1>
    <p class="lede">Nothing lies down this path.</p>
    <p><a class="btn btn--primary" href="index.html">Return to the bonfire</a></p>
  </main>
"""
    write("404.html", head(f"You have strayed — {BRAND}", "Page not found.") + header() + body + footer() + scripts("core", "embers") + "\n</body>\n</html>\n")


if __name__ == "__main__":
    build_home()
    build_about()
    build_404()
    for game in GAMES:
        build_browse(game)
        build_studio(game)
