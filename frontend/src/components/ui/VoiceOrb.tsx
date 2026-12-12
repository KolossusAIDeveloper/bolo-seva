import { useEffect, useRef } from "react";

import { cx } from "@/lib/cx";
import { micLevel, useSpeaking } from "@/lib/voiceSignal";

/**
 * The layers around the microphone button that show what the voice is doing.
 * Each state means one thing, and the agent also says it:
 *  - listening: rings that grow with how loud the customer is speaking,
 *  - thinking:  an arc turning around the button while the answer is checked,
 *  - speaking:  a warm marigold pulse while the agent's voice plays,
 *  - idle:      a slow breath, so the button looks alive and pressable.
 * Decorative (aria-hidden); the button keeps its own label. With reduced motion
 * or accessibility mode the rings stand still and the pulses become a steady ring.
 */
export function VoiceOrb({ listening, working, inline = false, idle = true }: { listening: boolean; working: boolean; inline?: boolean; idle?: boolean }) {
  const speaking = useSpeaking();
  const rings = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (!listening) return;
    const calm =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("a11y");
    if (calm) return;
    let raf = 0;
    let smooth = 0;
    const frame = () => {
      smooth += (micLevel() - smooth) * 0.22;
      rings.current.forEach((r, i) => {
        if (!r) return;
        r.style.transform = `scale(${1 + smooth * (0.28 + i * 0.26)})`;
        r.style.opacity = String(Math.max(0, 0.7 - i * 0.2 + smooth * 0.3));
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [listening]);

  const inset = inline ? "-inset-1" : "-inset-2";
  return (
    <>
      {listening && (
        <>
          <span aria-hidden="true" className={cx("pointer-events-none absolute animate-ring rounded-full border-[3px] border-danger", inset)} />
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              ref={(el) => (rings.current[i] = el)}
              aria-hidden="true"
              className={cx("pointer-events-none absolute rounded-full border-2 border-danger/70 will-change-transform", inset)}
              style={{ opacity: 0 }}
            />
          ))}
        </>
      )}
      {working && !listening && <span aria-hidden="true" className={cx("orb-think pointer-events-none absolute rounded-full", inline ? "-inset-1" : "-inset-1.5")} />}
      {speaking && !listening && !working && <span aria-hidden="true" className={cx("orb-speak pointer-events-none absolute inset-0 rounded-full")} />}
      {idle && !inline && !speaking && !listening && !working && <span aria-hidden="true" className="orb-idle pointer-events-none absolute inset-0 rounded-full" />}
    </>
  );
}
