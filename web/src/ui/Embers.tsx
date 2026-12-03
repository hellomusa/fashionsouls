import { useEffect, useRef } from "react";

interface Ember {
  x: number;
  y: number;
  rise: number;
  drift: number;
  phase: number;
  size: number;
  age: number;
  life: number;
}

/**
 * A few embers rising from the fire, drawn behind content. Paused off-screen
 * or in a hidden tab; nothing at all for reduced motion or in the light theme.
 */
export function Embers({ count = 14 }: { count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let visible = true;
    let frame = 0;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.width = Math.max(1, Math.round(host.clientWidth * dpr));
      height = canvas.height = Math.max(1, Math.round(host.clientHeight * dpr));
    };
    const spawn = (ember: Partial<Ember>, scatter: boolean): Ember =>
      Object.assign(ember, {
        x: width * (0.25 + Math.random() * 0.5),
        y: scatter ? height * (0.35 + Math.random() * 0.65) : height + 4 * dpr,
        rise: (0.18 + Math.random() * 0.42) * dpr,
        drift: (Math.random() - 0.5) * 0.12 * dpr,
        phase: Math.random() * Math.PI * 2,
        size: (0.6 + Math.random() * 1.1) * dpr,
        age: scatter ? Math.random() * 300 : 0,
        life: 380 + Math.random() * 520,
      });

    resize();
    const embers = Array.from({ length: count }, () => spawn({}, true));

    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!visible || document.hidden) return;
      ctx.clearRect(0, 0, width, height);
      if (document.documentElement.dataset.theme === "light") return;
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
    };

    const resizer = new ResizeObserver(resize);
    resizer.observe(host);
    const watcher = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
    });
    watcher.observe(host);
    tick();
    return () => {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      watcher.disconnect();
    };
  }, [count]);

  return <canvas ref={ref} className="embers" aria-hidden="true" />;
}
