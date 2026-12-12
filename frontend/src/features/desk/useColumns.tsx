import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { cx } from "@/lib/cx";

/**
 * The laptop desk's three columns: chat | form | guide. The helper drags the
 * line between them to make the chat or the guide wider; the form takes what
 * is left. The guide can be closed. Widths are kept for next time.
 */
const KEY = "bolo-seva.deskColumns";
export const CHAT = { min: 300, max: 680, initial: 400 };
export const GUIDE = { min: 260, max: 560, initial: 340 };
/** The form never gets narrower than this; a drag that would squeeze it stops. */
const FORM_MIN = 360;

interface Columns {
  chat: number;
  guide: number;
  guideOpen: boolean;
}

function load(): Columns {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Columns> | null;
    return {
      chat: clamp(Number(raw?.chat) || CHAT.initial, CHAT.min, CHAT.max),
      guide: clamp(Number(raw?.guide) || GUIDE.initial, GUIDE.min, GUIDE.max),
      guideOpen: raw?.guideOpen !== false,
    };
  } catch {
    return { chat: CHAT.initial, guide: GUIDE.initial, guideOpen: true };
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function useColumns() {
  const [cols, setCols] = useState<Columns>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(cols));
    } catch {
      /* private mode: widths are just not kept */
    }
  }, [cols]);

  /** The widest a column may be right now, so the form keeps its room. */
  const room = useCallback(
    (which: "chat" | "guide", c: Columns) => {
      const other = which === "chat" ? (c.guideOpen ? c.guide : 0) : c.chat;
      return window.innerWidth - other - FORM_MIN;
    },
    [],
  );

  const setWidth = useCallback(
    (which: "chat" | "guide", px: number) =>
      setCols((c) => {
        const lim = which === "chat" ? CHAT : GUIDE;
        return { ...c, [which]: Math.round(clamp(px, lim.min, Math.min(lim.max, Math.max(lim.min, room(which, c))))) };
      }),
    [room],
  );

  const template = `${cols.chat}px minmax(0,1fr)${cols.guideOpen ? ` ${cols.guide}px` : ""}`;
  return {
    ...cols,
    template,
    setWidth,
    reset: (which: "chat" | "guide") => setWidth(which, which === "chat" ? CHAT.initial : GUIDE.initial),
    setGuideOpen: (open: boolean) => setCols((c) => ({ ...c, guideOpen: open })),
  };
}

/**
 * The line between two columns. Drag it, or focus it and use the arrow keys
 * (Home for the starting width). Double-click puts it back.
 * `side` is which edge of its column it sits on: the chat's right edge grows
 * the chat when dragged right; the guide's left edge grows the guide when
 * dragged left.
 */
export function ColumnHandle({
  label,
  width,
  min,
  max,
  side,
  onWidth,
  onReset,
}: {
  label: string;
  width: number;
  min: number;
  max: number;
  side: "right" | "left";
  onWidth: (px: number) => void;
  onReset: () => void;
}) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, w: width };
    setDragging(true);
    document.documentElement.classList.add("col-resizing");
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    onWidth(start.current.w + (side === "right" ? dx : -dx));
  };
  const up = () => {
    start.current = null;
    setDragging(false);
    document.documentElement.classList.remove("col-resizing");
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 64 : 16;
    const grow = side === "right" ? "ArrowRight" : "ArrowLeft";
    const shrink = side === "right" ? "ArrowLeft" : "ArrowRight";
    if (e.key === grow) onWidth(width + step);
    else if (e.key === shrink) onWidth(width - step);
    else if (e.key === "Home") onReset();
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={onReset}
      onKeyDown={key}
      className={cx(
        "group absolute inset-y-0 z-20 hidden w-3 cursor-col-resize touch-none outline-none lg:block",
        side === "right" ? "-right-1.5" : "-left-1.5",
      )}
    >
      <span className={cx("absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 transition-colors", dragging ? "bg-now" : "bg-transparent group-hover:bg-now/60 group-focus-visible:bg-now")} />
      <span className={cx("absolute left-1/2 top-1/2 grid h-10 w-2.5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface shadow-sm transition", dragging ? "border-now" : "opacity-70 group-hover:opacity-100")}>
        <i className="h-4 w-[2px] rounded bg-ink-3/60" />
      </span>
    </div>
  );
}
