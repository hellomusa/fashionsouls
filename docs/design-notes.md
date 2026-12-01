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
| Display, titles, item names in dialogs | Cormorant Garamond 500 | large, light weight, slightly tight tracking |
| Labels, nav, buttons, tabs, slots, notifications | Cormorant SC 600 | true small caps with 0.04–0.07em tracking; **never** `text-transform: uppercase` |
| Body, inputs, card names, numbers | EB Garamond 400/500 | 16.5px base; `lining-nums` (plus `tabular-nums` for counts and hex codes) |

Small caps carry most of the "menu" feeling, so use them for anything that names a thing, and body text for anything that describes it.

## Motifs

- **Hairlines that fade at both ends** (`linear-gradient(90deg, transparent, line, transparent)`) under the header, above the footer and under section titles, as in a menu divider.
- **Lozenges.** Colour swatches, palette marks, slider dots and step bullets are small diamonds: the heraldic lozenge, which ties into the name *Tincture*.
- **Angular controls.** 2–4 px radii. No pills. Circles only for range thumbs.
- **Ember selection.** A selected tab gets a short glowing underline. Primary buttons are lit from within (an ember gradient and soft outer glow), not filled solid. Hover brightens text with a faint glow.
- **Notifications** are a dark band that fades at both ends, with ember hairlines above and below and small-caps text, low on the screen.
- **Film grain and vignette** over everything, very faint, so black reads as a surface, not a void.

## Light and motion

| What | Where | How |
|---|---|---|
| Firelight | every page (`body::before`) | radial ember glow from below the viewport plus a vignette; opacity steps irregularly between 0.86 and 1 over 9 s |
| Grain | every page (`body::after`) | SVG fractal noise at 6% opacity, overlay blend |
| Floor light | figure (outfit page, showcase, export) | low ember ellipse under the feet, behind the pieces |
| Embers | home showcase, 404 | `assets/js/embers.js`: 14–18 sparks, additive blending, drawn *behind* the figure; paused off-screen or in a hidden tab; off for reduced motion and in the light theme |
| Covers | home | desaturated and dimmed until hovered ("banked"), then they warm up |
| Page load | every page | 400 ms opacity fade on `main` (opacity only: a transform would break the fixed mobile sheet) |

## Voice

Plain and short, with the occasional in-world word where it lands naturally. Never a meme dump, never lore cosplay.

| Situation | Text |
|---|---|
| Home eyebrow | Fashion is the true endgame |
| Home headline | Find your colours. |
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
- Use `text-transform: uppercase` for labels (use Cormorant SC).
- Animate anything continuously except the firelight and embers.
- Write more than one sentence where a phrase will do.

## Checking changes

Screenshot both themes, desktop and mobile, on all four page types (home, wardrobe, outfit, about) plus the 404 and an exported card. Ask of each change: is the armour easier to see? Is there less on the screen than before?
