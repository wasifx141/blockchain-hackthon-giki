"use client";

import { useEffect, useRef } from "react";

/**
 * Animated pixel-grid background: a dot-matrix of small cells lit by drifting
 * waves, with bright columns streaming downward. Colors come from --primary /
 * --primary-glow so it follows the theme.
 */
export function PixelShaderBg({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const CELL = 14;
    const SIZE = 3;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const readColor = (token: string, fallback: string) => {
      const probe = document.createElement("span");
      probe.style.color = `var(${token}, ${fallback})`;
      probe.style.display = "none";
      document.body.appendChild(probe);
      const rgb = getComputedStyle(probe).color;
      probe.remove();
      return rgb;
    };
    let base = "";
    let glow = "";
    const refreshColors = () => {
      base = readColor("--primary", "rgb(150,100,255)");
      glow = readColor("--primary-glow", "rgb(210,180,255)");
    };
    refreshColors();

    let cols = 0;
    let rows = 0;
    let dpr = 1;
    let streams: { y: number; speed: number; len: number; active: boolean }[] =
      [];

    const newStream = (randomStart: boolean) => ({
      y: randomStart ? Math.random() * rows : -Math.random() * rows * 0.5,
      speed: 4 + Math.random() * 10,
      len: 6 + Math.floor(Math.random() * 18),
      active: Math.random() < 0.18,
    });

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CELL);
      rows = Math.ceil(h / CELL);
      streams = Array.from({ length: cols }, () => newStream(true));
    };

    const hash = (x: number, y: number) => {
      const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    };

    let raf = 0;
    let last = performance.now();
    let t = 0;

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt;

      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.clearRect(0, 0, w, h);

      for (let c = 0; c < cols; c++) {
        const s = streams[c]!;
        s.y += s.speed * dt;
        if (s.y - s.len > rows) streams[c] = newStream(false);
      }

      const off = (CELL - SIZE) / 2;
      for (let c = 0; c < cols; c++) {
        const s = streams[c]!;
        for (let r = 0; r < rows; r++) {
          const wave =
            Math.sin(c * 0.11 + t * 0.6) * Math.cos(r * 0.09 - t * 0.4) +
            Math.sin((c + r) * 0.05 + t * 0.3);
          let a = Math.max(0, wave) * 0.14;

          const hv = hash(c, r);
          if (hv > 0.985) a += (Math.sin(t * 3 + hv * 50) * 0.5 + 0.5) * 0.35;

          let head = false;
          if (s.active) {
            const d = s.y - r;
            if (d >= 0 && d < s.len) {
              const k = 1 - d / s.len;
              a += k * 0.55;
              head = d < 1;
            }
          }

          a = Math.max(a, 0.035);
          if (a <= 0.036) {
            ctx.globalAlpha = 0.035;
            ctx.fillStyle = base;
          } else {
            ctx.globalAlpha = Math.min(a, 1);
            ctx.fillStyle = head ? glow : base;
          }
          ctx.fillRect(c * CELL + off, r * CELL + off, SIZE, SIZE);
        }
      }
      ctx.globalAlpha = 1;

      if (!reduceMotion) raf = requestAnimationFrame(draw);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(draw);
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else if (!reduceMotion) start();
    };
    const onResize = () => {
      resize();
      if (reduceMotion) draw(performance.now());
    };

    const mo = new MutationObserver(refreshColors);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    resize();
    start();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      mo.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none fixed inset-0 -z-10 [mask-image:radial-gradient(120%_90%_at_50%_0%,black_30%,transparent_85%)] ${className}`}
    />
  );
}
