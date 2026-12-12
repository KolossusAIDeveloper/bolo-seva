/**
 * The bank form drawn on the top sheet of the 3D paper (features/home/HomeWorld3D.tsx):
 * a plain account-opening page, filled in block capitals up to `n` characters.
 * A canvas drawing, so it costs no image download.
 */

export const PEN = "#1B3FB0";
export const INK = "#15171C";
export const MARIGOLD = "#FFC42E";

/** What the top sheet spells out, field by field. */
export const FIELDS = [
  { label: "1. Full Name (in BLOCK CAPITALS)", value: "RAMESHBHAI PATEL", cells: 16 },
  { label: "2. Date of Birth (DD MM YYYY)", value: "17041991", cells: 8 },
  { label: "3. Mobile Number", value: "9876543210", cells: 10 },
] as const;
export const TOTAL = FIELDS.reduce((n, f) => n + f.value.length, 0);
/** Draws the top sheet: a plain bank form with `n` characters written in. */
export function drawForm(ctx: CanvasRenderingContext2D, n: number) {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, w, h);
  const x0 = 80;

  ctx.fillStyle = INK;
  ctx.font = "700 46px Arial, Helvetica, sans-serif";
  ctx.fillText("ACCOUNT OPENING FORM", x0, 120);
  ctx.font = "400 26px Arial, Helvetica, sans-serif";
  ctx.fillStyle = "#5b5f6a";
  ctx.fillText("Individuals · Please fill in BLOCK CAPITALS · Page 1 of 20", x0, 166);
  ctx.fillStyle = INK;
  ctx.fillRect(x0, 192, w - 2 * x0, 3);

  let left = n;
  let y = 270;
  const cell = (w - 2 * x0) / 16;
  for (const f of FIELDS) {
    ctx.fillStyle = INK;
    ctx.font = "700 28px Arial, Helvetica, sans-serif";
    ctx.fillText(f.label, x0, y);
    const top = y + 20;
    const shown = Math.max(0, Math.min(f.value.length, left));
    const current = left >= 0 && left < f.value.length ? left : -1;
    for (let i = 0; i < f.cells; i++) {
      const cx = x0 + i * cell;
      if (i === current) {
        ctx.fillStyle = "rgba(255,164,27,.3)";
        ctx.fillRect(cx, top, cell, cell * 1.15);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cx, top, cell, cell * 1.15);
      const ch = f.value[i];
      if (i < shown && ch && ch !== " ") {
        ctx.fillStyle = PEN;
        ctx.font = `600 ${Math.round(cell * 0.72)}px "IBM Plex Mono", Consolas, monospace`;
        ctx.textAlign = "center";
        ctx.fillText(ch, cx + cell / 2, top + cell * 0.86);
        ctx.textAlign = "left";
      }
    }
    if (current >= 0) {
      ctx.strokeStyle = MARIGOLD;
      ctx.lineWidth = 7;
      ctx.strokeRect(x0 + current * cell, top, cell, cell * 1.15);
    }
    left -= f.value.length;
    y = top + cell * 1.15 + 92;
  }

  // The rest of the page: printed lines nobody needs to read.
  ctx.fillStyle = "#d9dbe1";
  for (let i = 0; i < 9; i++) {
    const ly = y + i * 62;
    ctx.fillRect(x0, ly, 260, 14);
    ctx.fillRect(x0 + 290, ly, w - 2 * x0 - 290 - (i % 3) * 120, 14);
  }

  // The signature box is always left empty: the customer signs on paper.
  const sy = h - 250;
  ctx.setLineDash([14, 10]);
  ctx.strokeStyle = "#8a8f9c";
  ctx.lineWidth = 3;
  ctx.strokeRect(w - x0 - 420, sy, 420, 150);
  ctx.setLineDash([]);
  ctx.fillStyle = "#5b5f6a";
  ctx.font = "400 24px Arial, Helvetica, sans-serif";
  ctx.fillText("Signature of the applicant", w - x0 - 420, sy + 186);
}

