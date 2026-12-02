// Runs synchronously in <head> so the page never flashes the wrong theme.
(function () {
  var stored = null;
  try { stored = localStorage.getItem("fashionsouls:theme"); } catch (e) {}
  var theme = stored || (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  document.documentElement.dataset.theme = theme;
})();
