import { useEffect, useState } from "react";

type NavigatorHints = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

/**
 * Whether this visitor gets the decorative 3D scene. Everyone else sees the
 * same page without it, so nothing depends on it. No 3D when:
 *  - the screen is narrower than `minWidth` (phones and small tablets),
 *  - the visitor asked for reduced motion, or accessibility mode is on,
 *  - the browser reports under 4 GB of memory, or data saver is on,
 *  - WebGL is not available.
 * Re-checked when the width or the motion preference changes.
 */
/** True when motion should stay still: reduced motion is asked for, or accessibility mode is on. */
export function calm(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("a11y");
}

export function canRun3D(minWidth = 1024): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  if (!window.matchMedia(`(min-width: ${minWidth}px)`).matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (document.documentElement.classList.contains("a11y")) return false; // accessibility mode calms motion
  const nav = navigator as NavigatorHints;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 4) return false;
  if (nav.connection?.saveData) return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function useCanRun3D(minWidth = 1024): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const check = () => setOk(canRun3D(minWidth));
    check();
    const wide = window.matchMedia(`(min-width: ${minWidth}px)`);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    wide.addEventListener("change", check);
    calm.addEventListener("change", check);
    return () => {
      wide.removeEventListener("change", check);
      calm.removeEventListener("change", check);
    };
  }, [minWidth]);
  return ok;
}
