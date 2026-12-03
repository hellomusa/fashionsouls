# Design notes: the bonfire

What the site should feel like, the rules that get it there, and what to avoid. Read this before changing anything visual or any copy.

## The idea

Resting at a bonfire: dark, quiet, warm, safe for a moment. Light comes from one low source, and everything else falls into shadow. The interface steps back so the armour can be looked at.

It should feel like a Souls game without imitating one. No game logos, no copied menus or UI art, no fonts traced from the games. The feeling comes from light, type, spacing and restraint.

## Principles

1. **Colour accuracy first.** This is a colour-matching tool. Firelight warms the room, never the items. Icons, the figure and swatches are always drawn untinted, and the floor light is painted *behind* the figure.
2. **One light.** A single warm glow rises from below the viewport and breathes slowly. Everything else is shadow. Don't add other glows except to show state (selected, primary, focus).
3. **Less is more.** Before adding an element, a border, an icon or a sentence, check whether removing something would work better.
4. **Motion is slow and rare.** Fades of 200–700 ms. Nothing bounces. Flicker is irregular and barely perceptible. Everything stops for `prefers-reduced-motion`.
5. **Words are few.** Say it plainly, then cut a third.

## Palette

Defined as tokens in `assets/css/site.css`. Use them; never hard-code colours.

| Token | Bonfire (dark) | Ash (light) | Use |
|---|---|---|---|
| `--bg` | `#0b0907` warm black | `#ede6d9` parchment | page |
| `--surface` / `-2` / `-3` | `#120f0c` / `#1a1612` / `#241e18` | `#f5efe4` / `#e6ddcd` / `#dcd1be` | panels, hovers, tracks |
| `--text` | `#e8dfce` bone | `#1f1912` ink | primary text |
| `--muted` / `--faint` | `#a3967f` / `#6c6253` | `#5e5242` / `#978a75` | secondary, tertiary |
| `--line` / `--line-strong` | warm hairlines at 10% / 20% | 13% / 24% | dividers, borders |
| `--ember` | `255, 146, 64` (RGB triplet) | `200, 110, 40` | light, glow, selection: always used as `rgba(var(--ember), a)` |
| `--accent` | `#dc9a55` | `#94541c` | small solid marks (lozenge bullets) |

Dark is the default and the intended experience. Light ("ash") is parchment by daylight: the same layout and type, without the firelight, embers or glow.

## Type

| Role | Font | Notes |
|---|---|---|
| Display, titles, item names in dialogs | Cormorant Garamond 500 | large, slightly tight tracking |
| Labels, nav, buttons, tabs, slots, notifications | EB Garamond 500 (`--caps`) | sentence case, no tracking; **never** `text-transform: uppercase` |
| Body, inputs, card names, numbers | EB Garamond 400/500 | `lining-nums`, plus `tabular-nums` for counts and hex codes |

Labels used to be set in Cormorant SC small caps. They read like a game menu but were slow to scan, so labels are now plain sentence case in the body face at weight 500: the display serif carries the mood, and everything you click or read stays easy. Weight, not case, separates a label from the text it names.

### Scale

Eight sizes, no others. Pick by role, not by eye.

| Token | Size | Role |
|---|---|---|
| `--t-xs` | 13 | fine print, counts, game names under matches |
| `--t-sm` | 15 | labels, captions, secondary text, card names |
| `--t-base` | 17 | body, controls, nav |
| `--t-md` | 20 | lede, notifications |
| `--t-lg` | 24 | small headings (steps, showcase name, brand) |
| `--t-xl` | 32 | section, dialog and prose headings |
| `--t-2xl` | 36–48 (fluid) | page titles, outfit name |
| `--t-3xl` | 44–76 (fluid) | the one display line on a page |

Line heights: `--lh-tight` 1.04 (display), `--lh-heading` 1.2, `--lh-ui` 1.3 (names in cards and lists), `--lh-text` 1.5 (short secondary text), `--lh-body` 1.6. Tracking: `--track-caps`, `--track-display`, `--track-code` (hex codes). Running text is capped at `--measure` (34em, about 65 characters).

## Layout

- **Spacing** is a 4-point base on an 8-point rhythm: `--s-1` 4 to `--s-10` 128. Use the tokens; raw pixels are only allowed for hairline offsets (1–3 px).
- **Grid:** pages sit in a 1200 px container (1440 wide, 720 narrow) with a fluid gutter of 20–48 px. The home hero is a 12-column grid: copy over columns 1–5, showcase over 7–12.
- **Sections** share one header pattern: small-caps eyebrow, a `--t-xl` title, an optional aside on the right, then a fading hairline. Sections are separated by `--s-10`.
- **Controls** come in three heights only: `--h-sm` 32 (tools, segmented, small icon buttons), `--h-md` 40 (buttons, fields, tabs), `--h-lg` 48 (hero actions). Everything in a toolbar shares one height.
- **Radii:** `--r-sm` 2 px for controls, `--r-md` 4 px for panels, cards and dialogs. Lozenges use 1 px.

### Audit

Before the rebuild the stylesheet had 28 font sizes, 8 letter-spacings, 13 line heights, 21 radii and 30 ad-hoc spacing values. After: 9 sizes (the scale plus `0` for an icon-only label), 4 tracking values, 5 line heights, 5 radii and 10 spacing tokens. Keep it that way: before adding a value, use a token or add one here.

## Name and first screen

The site is **Fashion Souls**: the community's own name for dressing up in these games, so it says what the site is about on its own. The first screen, on any device, must name the games (eyebrow) and say what the site does (headline) before anything else, and offer the games themselves as the first action. The wordmark stays visible on phones except on game pages, where the game switcher needs the room.

## Interface conventions

Rules the dressing room follows; apply them everywhere.

- **One word per thing.** Armour and weapons are *pieces*, never "items". Slots are Head, Chest, Hands, Legs, Main hand, Off hand.
- **One page to dress.** Each game has one page, the dressing room: the figure and the wardrobe side by side, never a second page to go back and forth to. The old `<game>-outfit.html` files only forward links (share links included) to `<game>.html`.
- **Never show the same list twice.** The worn pieces are the body-part rail beside the figure and nothing else; owned, where to find and "Keep when shuffling" live in a piece's details.
- **Tapping a piece wears it.** The card image is the try-on button; tapping a worn piece takes it off. Details open from the card's name or the quiet ⋯ in the corner. On a computer, resting the pointer on a card tries it on the figure first, without committing.
- **What you wear is one tap from its details.** Tapping a worn part, on the figure or the rail, opens that piece's details and switches the grid to its part, so a replacement is one tap away after closing. The details window steps through the rest of the outfit (‹ › or ←/→).
- **A body part is a filter.** Choosing a part on the rail or the figure opens its tab; with one part open, ←/→ flip through its pieces and *Goes with outfit* ranks them against the rest of the look. 
- **The figure is always in view.** On desktop the stage is a sticky column (name and Save · Share · Export above the figure, weight and saved looks below). On phones it pins under the header at about a third of the screen with the rail on its right, and the grid scrolls beneath; the rest folds into the *Outfit* sheet.
- **Tool pages get tool-sized titles.** The game title is `--t-xl` with its count on the same baseline; content starts within the first third of the screen.
- **Teach once, in one line.** First-visit tips are a single dismissible sentence, not a boxed panel.
- **No boxes inside boxes.** Cards are the image tile with the name and palette below. Empty states inside panels are plain text.
- **State is shown by light, not fill.** Equipped pieces get an ember outline and a lit check; owned pieces get a lit lozenge. Never a solid coloured block.
- **Labels state what is, not what isn't.** "Owned" with an unlit lozenge, not "Not owned".
- **Colour is a tool, not decoration.** Colour matching is one way to search, not the point of the site: no colour strips under cards, sets or outfits, in the dressing room, in Present mode or on exported images. A piece's colours appear only in its details window, where they act as "Match this colour".
- **Icons get labels** unless they're universal (close, undo, theme). Mobile keeps the short labels "Complete" and "Shuffle".
- **Suggestions look like content.** The suggested outfit name renders in `--muted`, not the faint placeholder grey, so it doesn't read as disabled.

## Phones, recording and sharing

- **Touch targets** are at least 44px on touch screens (`pointer: coarse`); links and colour bars grow their tap area, not their look.
- **9:16 safe zones** for anything meant to be recorded or posted: keep names, figures and palettes clear of the top ~12% (app tabs), the right ~13% (like/comment buttons) and the bottom ~25% (caption, music). The Story export and Present mode both follow this.
- **Nothing on screen during recording that isn't the look.** Present mode suppresses notifications, fades its hint after two seconds and hides the close button unless the pointer moves.
- **Every width from 320px up.** No page may scroll sideways at 320, 375, 414, 768, 900, 1024, 1280, 1440 or 1920px, with every popover open. Under 380px the header tightens, the gutter drops to 16px. Popovers flip to the other side of their button if they would leave the screen.
- **Big lists paint in chunks.** The grid draws the first 48 cards at once and the rest over the next frames, so filtering never waits on a thousand cards (Elden Ring on a 4× slowed phone: first cards 3.4s → 1.8s).
- **Share where people already share:** images go to the system share sheet on phones; links get a 1200×630 preview image.

## Motifs

- **Hairlines that fade at both ends** (`linear-gradient(90deg, transparent, line, transparent)`) under the header, above the footer and under section titles, as in a menu divider.
- **Lozenges.** Colour swatches, palette marks, slider dots and step bullets are small diamonds: the heraldic lozenge, a nod to heraldic tinctures (the colour presets keep those names).
- **Angular controls.** 2–4 px radii. No pills. Circles only for range thumbs.
- **Ember selection.** A selected tab gets a short glowing underline. Primary buttons are lit from within (an ember gradient and soft outer glow), not filled solid. Hover brightens text with a faint glow.
- **Notifications** are a dark band that fades at both ends, with ember hairlines above and below and small-caps text, low on the screen.
- **Film grain and vignette** over everything, very faint, so black reads as a surface, not a void.

## Light and motion

| What | Where | How |
|---|---|---|
| Firelight | every page (`body::before`) | radial ember glow from below the viewport plus a vignette; opacity steps irregularly between 0.86 and 1 over 9 s |
| Grain | every page (`body::after`) | SVG fractal noise at 6% opacity, overlay blend |
| Floor light | figure (dressing room, showcase, export) | low ember ellipse under the feet, behind the pieces |
| Embers | home showcase, 404 | `assets/js/embers.js`: 14–18 sparks, additive blending, drawn *behind* the figure; paused off-screen or in a hidden tab; off for reduced motion and in the light theme |
| Covers | home | desaturated and dimmed until hovered ("banked"), then they warm up |
| Page load | every page | 400 ms opacity fade on `main` (opacity only: a transform would break the fixed mobile sheet) |

## Voice

Plain and short, with the occasional in-world word where it lands naturally. Never a meme dump, never lore cosplay.

| Situation | Text |
|---|---|
| Home headline | Build your look. |
| Home sections | Choose a game (the only section) |
| Loading | Kindling… |
| No results | Only ash here. / Nothing burns close to this colour. |
| Item actions | Try on · Take off · Wiki |
| Outfit panels | Equipment · Saved looks |
| Deleting a saved look | Forgotten: *name* |
| Load failure | The fire went out |
| 404 | You have strayed. / Nothing lies down this path. / Return to the bonfire |

Guidelines:
- Buttons are verbs, one or two words: *Save*, *Export*, *Wear this*, *Shuffle*.
- Notifications name the thing, not the action, when that's clear: an item name alone means it was equipped.
- No exclamation marks. No "Oops". No emoji.
- Explain once (the first-visit tips, the About page), then trust the user.

## Don't

- Tint, blend or filter item images or the figure.
- Add a second light source, coloured shadows on panels, or glows that don't signal state.
- Use pills, gradients on text, glassmorphism, or icon-plus-label clutter where a word will do.
- Set labels in capitals or small caps. Sentence case reads fastest.
- Animate anything continuously except the firelight and embers.
- Write more than one sentence where a phrase will do.

## Easy to use

- **One way in.** The landing page is a headline, an example outfit and the six covers. No second game chooser, no colour demo, no how-it-works: the covers peek above the fold on a laptop and come straight after the headline on a phone.
- **Every control is visible.** The ⋯ on each card, the body-part rail and the saved-look actions are always shown, not only on hover. Only the per-card *owned* diamond stays on hover on desktop; the item dialog has the same toggle.
- **Tabs are tabs.** A category tab shows that category only; tapping the open tab goes back to All. When the row runs off the edge it fades on that side, so it's clear there's more.
- **Nothing covers the figure.** The outfit tools sit in their own row above the stage, and notifications are a small bar at the bottom of the screen.
- **Advanced settings fold away.** Colour-matching sliders live in a closed *Matching settings* section inside the Colour menu; the *View* menu only sizes cards.
- **Plain words.** *View*, *Quick picks*, *Secondary colours*, *Match range*: say what it does.

## Responsiveness

Measured with the CPU slowed 4× (a mid-range phone), no tap should block the page for more than about 150ms:

- Grids paint the first screenful at once and the rest in later frames: cards in chunks of 160, sets in chunks of 24, picker pieces after the first 40. Cards and picker pieces use `content-visibility: auto` so off-screen ones cost nothing.
- Wearing a piece or marking it owned updates cards in place; nothing rebuilds the grid.
- Icon clean-up (shadow, specks, axis) runs in a worker; see figure-notes.

## Checking changes

Screenshot both themes, desktop and mobile, on all four page types (home, dressing room, about) plus the 404 and an exported card. Full-page screenshots paint the fixed firelight only over the first screenful; that band is an artifact, not a bug. Ask of each change: is the armour easier to see? Is there less on the screen than before?

### Safari

Test in WebKit as well as Chromium; iPhones only run WebKit. Things that broke there and the rules that came out of them:

- Don't lay out a grid on a `<button>`. Set tiles put their pieces in an inner span with absolutely placed quarters.
- Close menus on `pointerdown`, not `click`. iOS sends no click for a tap on plain text or background.
- Popovers on phones anchor to the toolbar, not their button, so they get the full width.
- Safari keeps Esc to leave full screen, so leaving full screen also leaves Present.
- A blob worker can't fetch in Safari. The page fetches the image and the worker only decodes it, and any worker error falls back to the main thread.
