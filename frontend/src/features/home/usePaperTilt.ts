import { useEffect } from "react";

import { calm } from "@/lib/canRun3D";

/**
 * Paper you can almost pick up: every card, printed sheet and figure on the home
 * page leans toward the pointer in 3D, with a soft sheen where the light hits,
 * and settles back when the pointer leaves. One listener for the whole page.
 * Off for touch, accessibility mode and reduced motion.
 */
const TILTABLE = "main figure, main .shadow-lift, main [data-tilt]";
const MAX_DEG = 7;

export function usePaperTilt() {
  useEffect(() => {
    if (calm() || !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
    let current: HTMLElement | null = null;
    let frame = 0;

    const reset = (el: HTMLElement) => {
      el.style.removeProperty("--tilt-x");
      el.style.removeProperty("--tilt-y");
      el.removeAttribute("data-tilting");
    };
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>(TILTABLE) ?? null;
      if (el !== current) {
        if (current) reset(current);
        current = el;
      }
      if (!el) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        el.setAttribute("data-tilting", "");
        el.style.setProperty("--tilt-x", `${(-y * MAX_DEG).toFixed(2)}deg`);
        el.style.setProperty("--tilt-y", `${(x * MAX_DEG).toFixed(2)}deg`);
        el.style.setProperty("--shine-x", `${((x + 0.5) * 100).toFixed(1)}%`);
        el.style.setProperty("--shine-y", `${((y + 0.5) * 100).toFixed(1)}%`);
      });
    };
    const leave = () => {
      if (current) reset(current);
      current = null;
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      if (current) reset(current);
    };
  }, []);
}
