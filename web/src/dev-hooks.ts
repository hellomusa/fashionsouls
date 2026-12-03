/** Development only: expose modules to browser scripts (scripts/figure-parity.mjs). */
import * as core from "./core";
import * as figure from "./figure";

declare global {
  interface Window {
    __fashionSouls?: { core: typeof core; figure: typeof figure };
  }
}

window.__fashionSouls = { core, figure };
