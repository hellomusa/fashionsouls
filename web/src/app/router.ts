/**
 * Routing by pathname, with the same URLs as the original site: index.html,
 * <game>.html and about.html. Every route is a real HTML file in the build
 * (see vite.config.ts), so links, share links and previews work without
 * rewrites on GitHub Pages. Old <game>-outfit.html links are forwarded.
 */
import { useSyncExternalStore } from "react";
import { isGameKey, type GameKey } from "../core";

export type Route = { page: "home" } | { page: "room"; game: GameKey } | { page: "about" } | { page: "missing" };

const BASE = import.meta.env.BASE_URL;

export function parseRoute(pathname: string): Route {
  const path = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname.replace(/^\//, "");
  if (path === "" || path === "index.html") return { page: "home" };
  if (path === "about.html") return { page: "about" };
  const game = path.match(/^([a-z0-9]+?)(?:-outfit)?\.html$/)?.[1];
  if (isGameKey(game)) return { page: "room", game };
  return { page: "missing" };
}

export function hrefFor(route: Route, query = ""): string {
  const file = route.page === "room" ? `${route.game}.html` : route.page === "about" ? "about.html" : "";
  return `${BASE}${file}${query ? `?${query.replace(/^\?/, "")}` : ""}`;
}

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("popstate", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("popstate", fn);
  };
}

/** Old outfit pages forward to the dressing room, keeping share-link params. */
function forwardLegacy() {
  const match = location.pathname.match(/^(.*\/)([a-z0-9]+)-outfit\.html$/);
  if (match) history.replaceState(null, "", `${match[1]}${match[2]}.html${location.search}${location.hash}`);
}

let cachedPath = "";
let cachedRoute: Route = { page: "home" };
function snapshot(): Route {
  if (location.pathname !== cachedPath) {
    forwardLegacy();
    cachedPath = location.pathname;
    cachedRoute = parseRoute(cachedPath);
  }
  return cachedRoute;
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot);
}

export function navigate(href: string, options: { replace?: boolean } = {}) {
  if (options.replace) history.replaceState(null, "", href);
  else history.pushState(null, "", href);
  listeners.forEach((fn) => fn());
  if (!options.replace) window.scrollTo(0, 0);
}
