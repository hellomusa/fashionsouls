/* Tincture — home: play the animated cover art on hover/focus only. */
(function () {
  "use strict";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = window.matchMedia("(hover: hover)").matches;
  if (reduceMotion || !canHover) return;

  document.querySelectorAll(".game-card").forEach((card) => {
    const img = card.querySelector("img[data-animated]");
    if (!img) return;
    const still = img.getAttribute("src");
    const animated = img.dataset.animated;
    let preloaded = null;

    const play = () => {
      if (!preloaded) {
        preloaded = new Image();
        preloaded.src = animated;
      }
      const swap = () => {
        if (card.matches(":hover, :focus-visible")) img.src = animated;
      };
      if (preloaded.complete) swap();
      else preloaded.addEventListener("load", swap, { once: true });
    };
    const stop = () => {
      img.src = still;
    };

    card.addEventListener("pointerenter", play);
    card.addEventListener("focus", play);
    card.addEventListener("pointerleave", stop);
    card.addEventListener("blur", stop);
  });
})();
