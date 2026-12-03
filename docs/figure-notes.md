# Outfit figure: how it works and how we got here

This is the running log for the outfit figure. It covers the dressed character in the dressing room, in Present mode, in the home-page showcase and in exported images. It records every rule, why the rule exists, the numbers behind it, and what was tried and dropped. Update it whenever the figure changes.

Code: `assets/js/figure.js` (layout and painting), `assets/js/core.js` (data, colour maths, stylist).
Checks: `tools/qa/` (see [Quality checks](#quality-checks)).

---

## Goal

Every outfit, in every game, should look like one dressed person:

- nothing too small or too large next to the rest of the outfit;
- pieces connect (helm to collar, gauntlet to sleeve, legs to hem);
- no stray shadows, outlines or floating bits;
- consistent light, shadow and sharpness, even though every icon was rendered separately.

The inputs are only the game's item icons and their colours. There are no 3D models and no real-world sizes, so everything below is measured from the icons.

---

## Pipeline

```
icon (HD 400 px, else 200 px)
  → strip baked drop shadow        stripShadow()
  → drop leftover fragments        dropFragments()
  → optional: stand weapons up     principal axis rotation
  → crop + measure                 alphaBounds(), measure()
  → size + place per slot          sizePiece(), compose()
  → paint                          paint()
```

`prepare()` caches each processed icon per game and image, so switching pieces is instant after the first load.

### 1. Strip the baked drop shadow

Every icon has a soft shadow rendered under the item: dark, semi-transparent pixels. A pixel with alpha ≤ 215 is faded by how dark it is: `keep = clamp((max(R,G,B) − 22) / 30, 0, 1)`. Pixels with alpha > 215 are the item itself and are left alone.

Fading rather than cutting keeps edges soft. Hard cutting produced jagged edges in the first prototype.

### 2. Drop leftover fragments

**Why:** the Real-ESRGAN upscaler sharpens the *outline* of the baked shadow into a thin, fairly opaque line that survives step 1. The bounding box then included the shadow's outline, so the item was scaled and placed as if it were much taller. This was the hidden cause of "floating" hats and short-looking chest pieces. One example is the Black Sorcerer Hat: the visible hat is 0.18 m, but it measured as 0.39 m.

**Rule:** label the connected blobs of solid pixels (alpha > 60). Keep a blob only if
- its area is ≥ 1.5% of the largest blob, **and**
- more than 35% of its pixels are interior (all 8 neighbours solid).

Outlines are almost all edge, so they go. Genuinely separate parts of an item are solid and stay: Balder Leggings' boots, a loose sash. Faint pixels survive only within 2 px of a kept blob.

### 3. Stand weapons up

For items in the weapon slots (not shields) with elongation > 1.8, rotate by the smaller angle that makes the long axis vertical. The long axis is the principal axis of the silhouette. Rotating by the smaller angle keeps whichever end was higher in the icon on top, which is usually the grip, so swords end up planted tip-down beside the figure.

### 4. Measure

From the cropped silhouette (alpha > 128):

| Measurement | How | Used for |
|---|---|---|
| `area`, `fill` | opaque pixels; area ÷ bounding-box area | mass-based sizing; spotting sparse pieces (crowns, cuffs) |
| `tips` | the outermost column in the top 70%, then the lowest row still reaching it (± 5% of width) | where sleeves end, for arms held out or hanging down |
| `tips.thick` | at the tip, the shorter of the vertical and horizontal solid runs | sleeve thickness at the wrist |
| `neck` | highest solid pixel in the central 20% of columns | collar height, to seat helms |
| `cuff`, `cuffWidth` | centroid and widest row of a gauntlet's top 15% | anchoring gauntlets to sleeves; sizing them to the sleeve |
| `fingerDir` | horizontal drift of the bottom 40% vs the top 40% | mirror gauntlets so fingers point away from the body |
| `elongation` | √(λ₁/λ₂) of the silhouette's covariance | long vs compact weapons |
| `cropped` | which image edges the item touches | icons cut off by the frame (common in Bloodborne) |

---

## Layout

World units are metres: x to the right, y up, origin on the floor at the figure's centre. The figure is about 1.8 m tall. Paint order, back to front: held items, legs, chest, head, hands.

### Size rules

The arms and the head are sized by **visible mass**: √(opaque area), converted to metres. That way a helm with a long plume, or an elbow-length gauntlet, isn't shrunk to fit a bounding box. The result is then clamped so the piece can't render too small or too large:

| Kind | Target | Height (min to max) | Width (min to max) |
|---|---|---|---|
| `head` (helms, hoods) | mass 0.24 | 0.25 to 0.50 | 0.20 to 0.42 |
| `worn` (hats, crowns, masks) | width 0.30 | 0.08 to 0.50 | 0.22 to 0.48 |
| `hands` | mass 0.155 | 0.19 to 0.36 | 0.10 to 0.29 |
| `shield` | mass 0.40 | 0.44 to 0.78 | 0.26 to 0.56 |
| `weapon` (long) | length 0.5 + 0.075 × elongation, 0.72 to 1.3 | 0.62 to 1.30 | 0.05 to 0.42 |
| `compact` (fists, bells, catalysts, guns) | mass 0.30 | 0.32 to 0.70 | 0.18 to 0.50 |

If an item's shape makes the bounds contradict each other, it gets the geometric mean of the two limits. `sizePiece()` is the single source of truth, used by both the figure and the audit.

### Chest

- Height `cfg.chest` (0.8 m by default; tuned per game), top at the shoulder line (1.5 m).
- The width is clamped to 0.46 to 0.95 m, so a narrow robe grows longer rather than thinner.
- Records the sleeve tips (with thickness) and the collar height for the other pieces.

### Legs

- Height `cfg.legs` (0.98 m), standing on the floor, at most 0.5 m wide. The width cap is skipped for icons cropped by the frame.
- **Short legs** (under 0.72 m tall once sized: skirts, waistcloths, loincloths) hang from the waist instead of standing on the floor, and the mannequin's legs show underneath.
- **Gap closing:** if the legs' top is below the chest's hem + 5 cm, the legs grow from the floor up until they tuck 6 cm under the hem, capped at 1.25 m tall and 0.8 m wide. This fixes the waist gaps on sets with short or wide chest icons, such as Xanthous.

### Head

A head piece is **worn** (sits on a head) if any of these hold:
- it's wide: height/width < 0.72 (brimmed hats);
- it's sparse: fill < 0.3 (crowns, circlets, headbands, masks, open-faced helms);
- it's short once sized as a helm: under 0.24 m (caps, berets, coifs).

Worn pieces are sized to a head's width, and the mannequin's head is drawn more solidly underneath so the piece reads as worn:
- hats: brim at the brow (top = 1.66 + 0.55 × height);
- tall masks (height/width > 1.5): cover the face (bottom at 1.53);
- crowns, circlets and tall hats: on top of the head (bottom at 1.64). If the widest row (the brim) sits well above the bottom of the icon, straps or ribbons hang below it, so the brim goes at 1.64 instead (Worker Hat, Alberich's Pointed Hat). A widest row in the upper half is antlers or horns, not a brim, and is ignored.

Anything named a helm, hood or cowl always replaces the head, whatever its shape (a hood that is mostly drape, such as the Black Hollow Mage Hood, read as sparse and floated above the head).

Every other head piece **replaces** the head. Its mass is capped at half the chest piece's mass, so narrow chests (common in Dark Souls II) don't end up with oversized heads. It's tucked into the chest's collar (bottom = collar − 16% of its height), with its top clamped to 1.60 to 1.98 m. The collar is clamped to 1.40 to 1.56 m first, because odd chest icons (one-shoulder tops, bodices, pauldrons) read a neck far too low. Without a chest piece the helm sits on the mannequin's neck (1.50 m) the same way, so short wide helms (Lionel's, Smelter Demon) don't float and tall crested ones don't sink into the shoulders.

Thin straps or ties hanging below a helm (rows under 15% of its widest, more than a tenth of its height, near the middle) are left out when it's tucked into the collar, so the solid part sits on the neck (Foot Soldier Helmet, the Varangian and Duelist helms, the monk hoods). Wide helms keep their downturned horns, and masks keep their beards and ties.

To check every head at once, render each one on its own set's chest and on the bare mannequin as contact sheets, with the centre line drawn.

### Hands

1. Sized by the `hands` rule above.
2. **Not lost in the sleeve:** the gauntlet's cuff must fill at least 70% of the sleeve's thickness at the wrist, boosting the scale by **at most 1.35×**. A hand comes *out of* a wide sleeve; it doesn't fill it. (An earlier version used 90% and allowed up to 0.42 m, which made gloves huge on puffy-sleeved robes such as High Priest, Confessor and Boletarian Royalty.)
3. **Final band**, applied after everything else: hand mass 0.13 to 0.19 m and height ≤ 0.36 m (`HAND_BAND`).
4. The cuff is anchored 2.5 cm inside the sleeve tip. Gauntlets are mirrored so the fingers point away from the body.
5. Sparse hand pieces (fill < 0.3: bracelets, cuffs, wraps) keep the mannequin's hand visible.

### Held items

Main hand on the figure's right (the viewer's left), off hand on the other side, 0.6 m from the centre, standing on the floor. Bloodborne's off-hand "shields" are firearms, so they use the compact or weapon rule.

### Arms and hands (`ARM`, `armsFrom`)

Chest icons are posed with the arms angled out and down, and the arms are part of the chest image. Where a sleeve reaches the wrist (most full sets, Bloodborne coats), the gauntlet hangs from the sleeve end as before. But sleeve ends land anywhere from 0.81 m to 1.29 m on the 1.8 m figure: short sleeves, pauldrons and sleeveless armour stop at the elbow or the shoulder, and a glove hung there put the hand at the ribs.

So the hand moves on down the arm from the sleeve end, along the game's arm angle (`handAngle`, below). How far is set by the reach from the shoulder joint (0.19 m out, 0.08 m below the top of the chest piece) to the sleeve end. The gauntlet's fingertips are placed 0.68 m along that line: a short glove moves down the arm; an elbow-length gauntlet already reaches and stays at the sleeve. Glove length is measured cuff to fingertips, whatever the icon's angle (`hypot(h − cuff, w/2)`). The gap between sleeve and glove is filled with a bare mannequin forearm as thick as the glove's cuff. With no gauntlet, the mannequin's forearm runs to the wrist (0.5 m) and the bare hand sits below it.

### Glove angle (`handAngle`)

Each game renders its armour on a model in its own pose, so its glove icons share an angle: the line from cuff to fingertips sits within a few degrees of the game's median (Elden Ring 37°, Demon's Souls 35°, Bloodborne 26°, DS3 23°, DS1 21°, DS2 18° from vertical). Chest icons follow the same pose, but their arm angle can't be read reliably from the outline: the sleeve's direction near its end could be measured on only about 2% of chests.

So each game has a configured `handAngle`, tuned by eye on close-ups of matching sets so gloves continue their sleeves: Elden Ring 30° (was 42°; gloves pointed too far outwards), Bloodborne 40°, Demon's Souls 40°, DS3 30°, DS1 23°, DS2 20° (default 25°). Every glove is turned in `prepare(…, { turn })` so its cuff-to-fingertips line lies at that angle (the outline's long axis is skewed by flared cuffs and spread fingers, so it isn't used), drawn on the left and mirrored on the right. Bare forearms run along the same line, so sleeve, forearm and glove read as one arm. Sizing uses the unturned icon, and rotation keeps pixel size, so turning never changes a glove's size.

### Head placement

- **Sideways:** a head is centred on its face band (the outline's middle between 40% and 75% of its height, below crests and plumes and above drapes), not its bounding box, and placed over the chest's collar opening (the middle of the solid run just below the collar's highest point). The collar can read oddly on one-sided collars and hoods, so the head stays within 3 cm (`HEAD_ALIGN`) of the chest's body axis. The mannequin's head follows the same line, so hats and crowns, centred on their brim, stay on it. All games.
- **Helm or hat:** shape decides (wide, sparse or short pieces are worn over the mannequin's head), except where the name says otherwise (`headKindByName`). Anything named a *helm* encloses the head: horns and wide brims had made Gargoyle, Pumpkin, Smelter Demon, Royal and Horned Warrior helms sit on top of the head like hats. *Masks*, *blindfolds* and *veils* cover the face. *Hats*, *caps*, *crowns*, *circlets* and *headbands* sit on the head even when tall and narrow (Worker Hat had been pulled down over the face).

### Lining up chest and legs (`alignBody`, Elden Ring)

Pieces were centred on their bounding boxes, but Elden Ring icons carry capes, tassets, belts and flaps off to one side, so tops and bottoms could sit a few centimetres apart. With `alignBody`, each is centred on its body axis instead:

- **Chest:** midway between the two sleeve ends. The arms are posed symmetrically, and this point sits within 1–2% of the icon frame's centre in every game, while the torso itself was too noisy to use (spread up to 11% of the width, from capes and tabards).
- **Legs:** midway between the waistband (top 8% of rows) and the feet (bottom 6%), so one flap or hanging belt doesn't pull it.

Shifts are capped at 5 cm. Tried on every game; only Elden Ring clearly improved (in Dark Souls the shift sometimes made sets look worse), so the flag is on for Elden Ring only.

### Bare legs between shorts and shoes

Some legs pieces are shorts or a loincloth at the top and shoes at the bottom, with nothing between (Commoner's Shoes, Finger Maiden Shoes, Perfumer Sarong…: 15 in Elden Ring, 11 across the other games). A run of empty rows longer than 12% of the piece's height, between 10% and 90% down, sets `bareLegs`, and the mannequin's legs are drawn behind the piece, following its axis.

### Which hand (`leftHandIcons`)

Every game draws a gauntlet as one glove, fingers pointing down-left, back of the hand showing. But the games disagree on *which* hand: Demon's Souls and Dark Souls I–III draw a right hand (thumb on the lower-right), Elden Ring and Bloodborne a left hand (thumb on the upper-left). The figure mirrors the glove so fingers point away from the body, which puts a right hand's thumb toward the body, as it should be with the back of the hand facing out, but sends a left hand's thumb outward: a left glove on the right arm.

Mirroring can't fix that, because it flips the fingers too. Instead, for games flagged `leftHandIcons`, `prepare(…, { swapHand: true })` reflects the glove across its own long axis: the cuff and fingers stay where they are and the thumb changes side, turning it into a right hand. The flag is per game because the split was clean: a skew measure of the hand's outline put 105 of 147 Elden Ring and Bloodborne gloves on the left-hand side and 5 on the other, and Demon's Souls and Dark Souls I the other way round (72 to 1); the uncertain ones were bracers and wraps with no hand showing.

### Per-game tuning (`GAME_TUNING`)

| Game | Changes | Why |
|---|---|---|
| Elden Ring | chest 0.84, left-hand gauntlets, hand angle 30°, align body | chest icons include more skirt; gloves drawn as left hands |
| Bloodborne | chest 1.02, shoulder 1.52, legs 1.0, left-hand gauntlets, hand angle 40° | coats run to the knee; icons are tightly cropped; gloves drawn as left hands |
| Demon's Souls | chest 0.84, hands mass × 0.9, hand angle 40° | gauntlet icons are chunky |
| Dark Souls | chest 0.76, hand angle 23° | chest icons stop at the waist |
| Dark Souls II | chest 0.86, legs 1.0, head mass × 0.92, hand angle 20° | icons have wide margins, tall narrow legs and narrow chests |
| Dark Souls III | hand angle 30° | reference set |

---

## Painting

- A soft radial glow behind the figure (fades to a transparent version of its own colour; fading to transparent black turns it grey).
- Contact shadows: an ellipse under the feet and one under each held item.
- Each piece gets a drop shadow offset down and to the right, so overlapping pieces shade the ones behind them (the chest shades the legs, gauntlets shade the sleeves).
- The mannequin is a faint dress-form silhouette drawn wherever a slot is empty, and under worn hats, crowns, bracelets and short legs.
- In the dressing room, newly added pieces fade in over 260 ms, and hovering a piece dims the rest. Resting the pointer on a card shows that piece on the figure (a preview layer over the outfit store) until the pointer leaves.
- Export: a 1080×1350 card (drawn at 2×) with the figure framed tightly to its content, the piece list with colour bars, the palette and a brand footer.

---

## High-resolution art

`pages/<game>/hd/` holds 400 px WebP versions of every icon (68 MB in total), used by the figure, item details and export. The grid keeps the 200 px icons so it stays fast. Built by `tools/build_hd_icons.py`:

| Source | Games | Notes |
|---|---|---|
| Original renders from git history (`pages/<game>/images/*.png`) | Elden Ring (927 items at 1024 px), Dark Souls III (all 640 at 512 px) | genuinely sharper |
| Real-ESRGAN `realesr-general-x4v3`, 4× then downsampled | Dark Souls I and II, Demon's Souls, Bloodborne, 254 newer Elden Ring items | Dark Souls I, II and Demon's Souls originals in history are *smaller* than the current icons; Bloodborne has none |

The compact model was chosen over `RealESRGAN_x4plus` after a side-by-side comparison. It's about 30× faster on CPU (about 1 s per icon versus 30 s) and only slightly smoother. Transparent pixels are colour-bled before upscaling to avoid dark halos, and alpha is upscaled through the model for crisp edges. That's also what sharpens the shadow outlines handled in step 2.

---

## Quality checks

Run from the repo root with a local server:

```bash
python3 -m http.server 8000
```

```bash
node tools/qa/size-audit.js qa-out
```

```bash
node tools/qa/figure-sheet.js qa-out 7 dark
```

```bash
node tools/qa/proportion-audit.js qa-out 160 3
```

- **size-audit:** runs every head, gauntlet, shield and weapon in every game through `sizePiece`, prints size percentiles, and writes galleries of the 10 smallest and 6 largest per slot at true scale, beside the mannequin's head or hand.
- **proportion-audit:** dresses the figure in random outfits (any pieces, 160 per game), measures how parts relate (hand to head, hand to chest, head to chest, legs to chest, sleeve boost) and renders the 6 most extreme outfits at each end of each ratio. This is the check for "gloves too big" or "head too small".
- **figure-sheet:** dresses the figure in random complete armour sets (3 per game) with a random weapon and shield. Use the same seed before and after a change (7 and 21 are the usual ones).

What to look for: floating pieces, gaps at the neck or waist, gauntlets smaller than their sleeves, hats hovering above the head, weapons that are tiny or lying flat.

### Latest audit (after fragment removal and the sleeve rule)

Metres, at the 1st, 10th, 50th, 90th and 99th percentiles:

| Slot | Count | Height | Width | Mass |
|---|---|---|---|---|
| Head | 536 | 0.14 / 0.29 / 0.37 / 0.48 / 0.59 | 0.17 / 0.20 / 0.26 / 0.33 / 0.42 | 0.11 / 0.21 / 0.24 / 0.24 / 0.26 |
| Hands | 412 | 0.19 / 0.22 / 0.28 / 0.35 / 0.36 | 0.15 / 0.18 / 0.21 / 0.27 / 0.29 | 0.12 / 0.14 / 0.15 / 0.15 / 0.16 |
| Off hand | 285 | 0.44 / 0.47 / 0.59 / 0.78 / 0.84 | 0.24 / 0.28 / 0.39 / 0.48 / 0.56 | 0.19 / 0.38 / 0.40 / 0.40 / 0.41 |
| Main hand | 1068 | 0.38 / 0.57 / 0.90 / 1.30 / 1.30 | 0.07 / 0.15 / 0.25 / 0.42 / 0.50 | 0.14 / 0.18 / 0.25 / 0.31 / 0.38 |

### Latest proportion audit (960 random outfits, seeds 3 and 11 agree)

Ratios of visible mass; for worn crowns and hats the head underneath is used. Values are at the 1st, 5th, 50th, 95th and 99th percentiles.

| Ratio | Before (sleeve rule at 90%, no caps) | After |
|---|---|---|
| hand ÷ head | 0.56 / 0.58 / 0.65 / 1.17 / 1.58 | 0.56 / 0.58 / 0.65 / 0.91 / 1.04 |
| hand ÷ chest | 0.20 / 0.22 / 0.29 / 0.44 / 0.51 | 0.20 / 0.22 / 0.28 / 0.35 / 0.38 |
| head ÷ chest | 0.20 / 0.27 / 0.42 / 0.51 / 0.53 | 0.25 / 0.29 / 0.42 / 0.50 / 0.50 |
| legs width ÷ chest width | 0.34 / 0.40 / 0.56 / 0.89 / 1.03 | unchanged: the wide cases are puffy greaves and Bloodborne's coat-tailed trousers, faithful to the art |
| sleeve boost | up to 1.88× | up to 1.35× |
| hand height (m) | up to 0.42 | up to 0.36 |

The smallest "heads" by mass are worn pieces (crowns, headbands) sized to head width, so they're the right size. The tallest are Dark Souls II helms whose icons include a hanging drape.

---

## Data fixes found along the way

| Game | Item | Problem | Fix |
|---|---|---|---|
| Dark Souls | 31 items | 404s: JSON paths in a different case from the file names | paths corrected |
| Dark Souls II | 69 items | Windows backslashes in paths | normalised |
| Elden Ring | Rosus' Axe | name `Rosus_ Axe` | renamed (file too) |
| Dark Souls III | Shira's Crown, White Preacher Head | underscores in names | renamed (files too) |
| Dark Souls | Chester's Gloves, Chester's Trousers | typed as `chest`, so they never appeared under Hands or Legs | types corrected |
| Dark Souls III | Dragonhead Shield, Dragonhead Greatshield | typed as `head` | types corrected to `shields` |
| Demon's Souls | Hands of God | typed `hands`, filed under Weapons | type corrected to `weapons` |
| Dark Souls III | Sorceror Hood, Court Sorceror Hood, Old Sorceror Hat | misspelt "Sorcerer" (names, files and wiki links) | corrected |
| Dark Souls II | Traveling Merchan Boots, Royal Swordman Helm, Scyther of Nahr Alma | typos (names, files and wiki links) | corrected to Merchant, Swordsman, Scythe |
| Elden Ring | Gaiuss Helm | typo | corrected to Gaius's Helm |
| Dark Souls III | Armor Of The Sun and 6 more | "Of/The" capitalised mid-name | lowercased |
| Dark Souls | `Icon11_r3_c9` (black trousers, gold trim, tan boots) | placeholder name | **unresolved**: couldn't identify the item confidently |

A correction: commit `507cd4a` said Chester's Trousers was "missing from the data". It wasn't; it was mis-typed as a chest piece. In fixing it, a rename briefly duplicated the `Icon11_r3_c9` entry. That's resolved, and the Dark Souls data now matches the original apart from the type fixes.

There are also 7 duplicate Elden Ring icon files (`… (Altered)_().webp`, `… _ (2).webp`) that the data doesn't reference. They're harmless and left alone.

---

## History

1. **3D prototype (tried and removed).** Each icon was "inflated" into a mesh using a distance-transform dome with shading relief, then dressed on a mannequin with three.js. The front view read well; the side and back views couldn't, because the icons carry no information about them. Removed in `5678196`.
2. **2D composite.** Pieces laid out on a figure at fixed heights, gauntlets hung from sleeve tips, weapons stood upright. Per-game tuning added after a contact sheet of every game's icon style.
3. **Collar seating and hats.** Helms tuck into the chest's collar; wide hats sit on a mannequin head.
4. **Frame crops.** Icons cut off by the frame skip the width cap (Bloodborne's Bone Ash Leggings had rendered at half size).
5. **High-res art.** Originals from history, plus upscaling.
6. **Mass-based sizing with bounds** (`SIZE_RULES`), replacing bounding-box heights; `worn` pieces; sparse bracelets keep the hand.
7. **Gauntlets never smaller than their sleeve**, and a bigger baseline hand.
8. **Short legs hang from the waist; waist gaps close.**
9. **Fragment removal**, which fixed the upscaler's sharpened shadow outlines and with them most floating pieces.
10. **Proportion audit and relational caps.** Gloves were too big on wide-sleeved robes: the sleeve rule dropped to 70% with a 1.35× cap and a final hand band; helms are capped at half the chest's mass; Dark Souls II heads trimmed 8%.
11. **Hands at arm's length.** Gauntlets followed the sleeve end even when it stopped at the elbow or the shoulder (Catarina, Havel's, Red-Eye Knight), putting hands at the ribs. Arms are now followed from the shoulder to a fixed reach, with a bare forearm in any gap. Sizes are unchanged (hand/head p99 0.97).
12. **Thumbs toward the body.** Elden Ring and Bloodborne draw gauntlets as left hands, so on the figure their thumbs pointed outward. Those games' gloves are now reflected across their length into right hands.
13. **Glove angle per game.** Gloves kept their icon's angle whatever the arm was doing. Each game now has a hand angle matching its model's pose; every glove is turned to it, and bare forearms follow the same line.
14. **Tops over bottoms (Elden Ring).** Chest and legs centred on their body axes rather than their bounding boxes; legs that are only shorts and shoes show the mannequin's legs between.
15. **Heads.** Centred on the face over the collar instead of on the bounding box; names settle helm, hat or mask where shape misleads.

## Known limits and ideas

- Each icon is rendered from its own angle, so a three-quarter helm can sit on a front-facing chest. This can't be fixed from the icons alone.
- Some icons are unusual by nature (Balder Leggings drawn as separate pieces, Bell Keeper's tiny boots).
- Possible next steps: per-item overrides (a small JSON of nudges for known oddities); matching exposure between pieces from different games; showing the item's real in-game silhouette for weapons that are drawn diagonally.

## Off the main thread

Cleaning an icon (reading its pixels, stripping the baked shadow, dropping specks, finding its bounds and long axis) is most of the cost of preparing a piece: about 150ms per HD icon on a mid-range phone. `clean()` sends the icon's URL to a worker that fetches, decodes and cleans it with `OffscreenCanvas`, and posts the pixels back; rotation, mirroring and measuring stay on the main thread. The worker is built from the same functions (`stripShadow`, `dropFragments`, `alphaBounds`, `principalAxis`) by stringifying them, so there is one copy of the code. Without `Worker`, `OffscreenCanvas` or `createImageBitmap`, or if the worker can't start (the site's CSP must allow `worker-src blob:`), it falls back to doing the same work here. Both paths give pixel-identical figures.
