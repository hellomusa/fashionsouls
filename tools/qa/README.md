# Quality checks

Visual and numeric checks for the outfit figure. They need Node and Playwright (`npm i -D playwright` or a global install), plus a local server from the repo root:

```bash
python3 -m http.server 8000
```

| Script | What it does |
|---|---|
| `size-audit.js <outDir> [slots]` | Runs every head, gauntlet, shield and weapon in every game through the figure's sizing, prints size percentiles in metres and writes galleries of the smallest and largest pieces at true scale. |
| `proportion-audit.js <outDir> [perGame] [seed]` | Dresses the figure in random outfits (any pieces), measures how parts relate to each other and renders the most extreme outfits for each ratio. |
| `figure-sheet.js <outDir> [seed] [dark\|light]` | Dresses the figure in random complete armour sets, three per game, as one contact sheet. Compare before and after a change with the same seed. |

Set `BASE_URL` to point at another server. See `docs/figure-notes.md` for what the rules are and what to look for.
