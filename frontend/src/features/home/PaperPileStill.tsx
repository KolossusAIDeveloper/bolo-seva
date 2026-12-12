import { cx } from "@/lib/cx";

/**
 * The hero's paper pile as a still picture, for everyone who does not get the
 * live 3D scene (phones, accessibility mode, slower devices). Plain CSS 3D, no
 * WebGL and no download: a few sheets lying on the desk, the top one already
 * filled in block capitals. Decorative.
 */
const LETTERS = ["R", "A", "M", "E", "S", "H"];

export function PaperPileStill({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cx("[perspective:1100px]", className)}>
      <div className="relative h-full w-full [transform-style:preserve-3d] [transform:rotateX(52deg)_rotateZ(-28deg)]">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className="absolute inset-0 rounded-[3px] border border-sheet-ink/10 bg-sheet shadow-[0_1px_2px_rgb(0_0_0/.08)]"
            style={{ transform: `translateZ(${i * 3.5}px) rotate(${((i * 37) % 7) - 3}deg)`, backgroundColor: i % 2 ? "#F7F2E8" : undefined }}
          />
        ))}
        <div
          className="absolute inset-0 grid content-start gap-[5%] rounded-[3px] bg-sheet p-[9%] text-sheet-ink shadow-[0_18px_40px_-12px_rgb(0_0_0/.35)] [container-type:inline-size]"
          style={{ transform: "translateZ(24px) rotate(1deg)" }}
        >
          <b className="font-[Arial,Helvetica,sans-serif] text-[7.5cqw] leading-none tracking-tight">ACCOUNT OPENING FORM</b>
          <i className="h-[1.2cqw] w-full bg-sheet-ink/70" />
          <i className="h-[2.6cqw] w-[70%] rounded bg-sheet-ink/25" />
          <span className="grid grid-cols-8 border border-sheet-ink">
            {Array.from({ length: 8 }, (_, k) => (
              <span key={k} className={cx("grid aspect-[3/4] place-items-center border-sheet-ink font-mono text-[8cqw] font-semibold text-pen", k < 7 && "border-r", k === 6 && "bg-coral/30")}>
                {LETTERS[k] ?? ""}
              </span>
            ))}
          </span>
          <i className="h-[2.6cqw] w-[55%] rounded bg-sheet-ink/25" />
          <span className="grid grid-cols-8 border border-sheet-ink">
            {Array.from({ length: 8 }, (_, k) => (
              <span key={k} className={cx("aspect-[3/4] border-sheet-ink", k < 7 && "border-r")} />
            ))}
          </span>
          {[90, 75, 85, 60].map((w, k) => (
            <i key={k} className="h-[2.2cqw] rounded bg-sheet-ink/15" style={{ width: `${w}%` }} />
          ))}
          <span className="mt-[4%] h-[16cqw] w-[55%] justify-self-end rounded-[2px] border-2 border-dashed border-sheet-ink/40" />
        </div>
      </div>
    </div>
  );
}
