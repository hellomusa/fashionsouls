/** Title and description per page. Used at runtime and when the build writes each HTML file. */
import { BRAND, GAMES, getGame } from "../core/games";
import type { Route } from "./router";

export interface PageMeta {
  title: string;
  description: string;
}

export function metaFor(route: Route): PageMeta {
  switch (route.page) {
    case "home":
      return { title: `${BRAND.name}: ${BRAND.tagline}`, description: "Every helm, armour and weapon from six FromSoftware games. Try pieces on, mix sets, and share the outfit." };
    case "room": {
      const game = getGame(route.game)!;
      return { title: `${game.title} dressing room — ${BRAND.name}`, description: game.blurb };
    }
    case "about":
      return {
        title: `About — ${BRAND.name}`,
        description: "How Fashion Souls matches armour by colour, builds the figure and keeps your looks.",
      };
    case "missing":
      return { title: `Lost — ${BRAND.name}`, description: "Nothing lies down this path." };
  }
}

/** Every page the build writes, as [file name, route]. */
export const STATIC_PAGES: [string, Route][] = [
  ["index.html", { page: "home" }],
  ["about.html", { page: "about" }],
  ["404.html", { page: "missing" }],
  ...GAMES.flatMap((game): [string, Route][] => [
    [`${game.key}.html`, { page: "room", game: game.key }],
    // Old outfit pages: same app, which forwards to the dressing room.
    [`${game.key}-outfit.html`, { page: "room", game: game.key }],
  ]),
];
