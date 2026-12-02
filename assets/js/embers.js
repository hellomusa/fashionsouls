/* Fashion Souls — a few embers rising from the fire.
 * Mount on any element with [data-embers="<count>"]. Drawn behind content,
 * paused off-screen or in a hidden tab, skipped for reduced motion and in the
 * light theme. */
(function () {
  "use strict";

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  function mount(host) {
    const canvas = document.createElement("canvas");
    canvas.className = "embers";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    const ctx = canvas.getContext("2d");
    const count = Number(host.dataset.embers) || 12;
    const embers = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let visible = true;
    let frame = 0;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.width = Math.max(1, Math.round(host.clientWidth * dpr));
      height = canvas.height = Math.max(1, Math.round(host.clientHeight * dpr));
    }

    function spawn(ember, scatter) {
      ember.x = width * (0.25 + Math.random() * 0.5);
      ember.y = scatter ? height * (0.35 + Math.random() * 0.65) : height + 4 * dpr;
      ember.rise = (0.18 + Math.random() * 0.42) * dpr;
      ember.drift = (Math.random() - 0.5) * 0.12 * dpr;
      ember.phase = Math.random() * Math.PI * 2;
      ember.size = (0.6 + Math.random() * 1.1) * dpr;
      ember.age = scatter ? Math.random() * 300 : 0;
      ember.life = 380 + Math.random() * 520;
      return ember;
    }

    for (let i = 0; i < count; i++) embers.push(spawn({}, true));

    function lit() {
      return document.documentElement.dataset.theme !== "light";
    }

    function tick() {
      frame = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;
      ctx.clearRect(0, 0, width, height);
      if (!lit()) return;
      ctx.globalCompositeOperation = "lighter";
      for (const ember of embers) {
        ember.age++;
        ember.y -= ember.rise;
        ember.x += ember.drift + Math.sin(ember.phase + ember.age * 0.018) * 0.22 * dpr;
        if (ember.age > ember.life || ember.y < -10) spawn(ember, false);
        // Fade in, burn, fade out, with a little flicker.
        const t = ember.age / ember.life;
        const flicker = 0.65 + 0.35 * Math.sin(ember.age * 0.21 + ember.phase);
        const alpha = Math.sin(Math.PI * Math.min(1, t)) * 0.75 * flicker;
        ctx.fillStyle = `rgba(255, 168, 92, ${alpha * 0.22})`;
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.size * 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 196, 128, ${alpha})`;
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
    }

    new ResizeObserver(resize).observe(host);
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    }).observe(host);
    resize();
    tick();
    return () => cancelAnimationFrame(frame);
  }

  function init() {
    document.querySelectorAll("[data-embers]").forEach(mount);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
