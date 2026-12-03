/**
 * Menus are <details data-menu> with a .popover inside. One set of document
 * listeners closes them on outside taps and Escape, and keeps popovers on
 * screen by flipping them to the other side of their button.
 */
export function installMenuBehaviour(): () => void {
  const onToggle = (event: Event) => {
    const menu = event.target;
    if (!(menu instanceof HTMLDetailsElement) || !menu.open) return;
    const pop = menu.querySelector<HTMLElement>(":scope > .popover");
    if (!pop) return;
    pop.style.left = pop.style.right = "";
    const edge = 8;
    const rect = pop.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    if (rect.right > width - edge) {
      pop.style.left = "auto";
      pop.style.right = "0";
    } else if (rect.left < edge) {
      pop.style.left = "0";
      pop.style.right = "auto";
    }
  };
  // pointerdown, not click: iOS Safari sends no click for taps on plain text or background.
  const onPointerDown = (event: PointerEvent) => {
    document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]").forEach((menu) => {
      if (!menu.contains(event.target as Node)) menu.removeAttribute("open");
    });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    document.querySelectorAll<HTMLDetailsElement>("details[data-menu][open]").forEach((menu) => {
      menu.removeAttribute("open");
      menu.querySelector("summary")?.focus();
    });
  };
  document.addEventListener("toggle", onToggle, true);
  document.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  return () => {
    document.removeEventListener("toggle", onToggle, true);
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("keydown", onKeyDown);
  };
}

/** Close the menu an element sits in. */
export function closeMenu(from: Element | null) {
  from?.closest("details[data-menu]")?.removeAttribute("open");
}
