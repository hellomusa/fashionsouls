/**
 * Minimal routing: the game lives in ?game=<key>, so every page is index.html
 * and GitHub Pages needs no rewrites. Share-link slot params sit alongside it.
 * Swap for a real router once there are more views.
 */
import { useSyncExternalStore } from "react";
import { isGameKey, type GameKey } from "../core";

function subscribe(fn: () => void) {
  window.addEventListener("popstate", fn);
  return () => window.removeEventListener("popstate", fn);
}

const readGame = (): GameKey | null => {
  const value = new URLSearchParams(location.search).get("game");
  return isGameKey(value) ? value : null;
};

export function useGameRoute(): GameKey | null {
  return useSyncExternalStore(subscribe, readGame);
}

export function gameHref(key: GameKey | null, extra = ""): string {
  const params = new URLSearchParams(extra);
  if (key) params.set("game", key);
  const query = params.toString();
  return `${import.meta.env.BASE_URL}${query ? `?${query}` : ""}`;
}

export function navigate(href: string) {
  history.pushState(null, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
