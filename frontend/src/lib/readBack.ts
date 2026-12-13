/**
 * Read-back "karaoke": which box the agent is reading out right now.
 *
 * The read-back is said as "Label: value; Label: value; …" (backend
 * agent/handlers/review.py, _ask_read_back), in the customer's language. Each
 * box's label in every language is known to the desk, so the order the boxes
 * are read in, and roughly when, comes from the sentence itself: a box lights
 * up when its label is reached. Only "label:" counts, so "Name" does not match
 * inside "Father's Name: …".
 */

export type Labels = Record<string, { gu?: string | null; en?: string | null; hi?: string | null; mr?: string | null }>;

export interface ReadMark {
  field: string;
  /** Where its label starts, as a fraction of the sentence (0..1). */
  at: number;
}

const isBoundary = (ch: string | undefined) => ch === undefined || /[\s;,.।:]/.test(ch);

/** The boxes named in a read-back sentence, in the order they are said. */
export function readBackOrder(text: string, labels: Labels): ReadMark[] {
  if (!text) return [];
  const found: { field: string; index: number; end: number }[] = [];
  for (const [field, names] of Object.entries(labels)) {
    let best = -1;
    let bestLen = 0;
    for (const name of [names.gu, names.hi, names.mr, names.en]) {
      const label = name?.trim();
      if (!label || label.length < 2) continue;
      let from = 0;
      while (from <= text.length) {
        const i = text.indexOf(`${label}:`, from);
        if (i < 0) break;
        if (isBoundary(text[i - 1])) {
          if (best < 0 || i < best) {
            best = i;
            bestLen = label.length;
          }
          break;
        }
        from = i + 1;
      }
    }
    if (best >= 0) found.push({ field, index: best, end: best + bestLen });
  }
  // A label found inside a longer one at the same place ("Name" in "Full Name") is dropped.
  const kept = found.filter((a) => !found.some((b) => b !== a && b.index <= a.index && b.end >= a.end && b.end - b.index > a.end - a.index));
  return kept.sort((a, b) => a.index - b.index).map((f) => ({ field: f.field, at: f.index / text.length }));
}

/** About how many characters a second the agent's voice says, at the normal rate. */
export const CHARS_PER_SECOND = 13;

/** The box being read `elapsedMs` after the voice started, or null before the first. */
export function readingAt(marks: ReadMark[], textLength: number, elapsedMs: number, rate = 1): string | null {
  if (!marks.length || textLength <= 0) return null;
  const said = (elapsedMs / 1000) * CHARS_PER_SECOND * rate;
  return readingAtFraction(marks, said / textLength);
}

/** The box being read when the voice is `frac` (0..1) of the way through the sentence. */
export function readingAtFraction(marks: ReadMark[], frac: number): string | null {
  let current: string | null = null;
  for (const m of marks) {
    if (m.at <= frac) current = m.field;
    else break;
  }
  return current;
}
