/**
 * Felt progress when a box is written: a soft pen tick per letter (made in code,
 * no audio file) and one short buzz on phones that can vibrate. For people who
 * will not look at a progress bar, hearing and feeling the box fill is the proof.
 *
 * Quiet by design: nothing plays until the page has had a tap (browsers require
 * it anyway), never while the agent is speaking over it, and it can be turned
 * off on this device with localStorage "bolo-seva.penTick" = "off".
 */

const KEY = "bolo-seva.penTick";
let ctx: AudioContext | null = null;

function soundOn(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

function audio(): AudioContext | null {
  if (typeof window === "undefined" || typeof window.AudioContext !== "function") return null;
  // Only after the person has interacted: never start a context ourselves.
  if (!navigator.userActivation?.hasBeenActive) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

/** One 30 ms burst of filtered noise: a nib touching paper. */
function tick(c: AudioContext, at: number, gain: number) {
  const length = Math.floor(c.sampleRate * 0.03);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const band = c.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 2800 + Math.random() * 900;
  band.Q.value = 1.4;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(band).connect(g).connect(c.destination);
  src.start(at);
}

/**
 * `letters` ticks, `stepMs` apart and starting after `startMs` (the same timing as the letters' ink animation),
 * and one buzz. Does nothing when sound is off, the tab is hidden or the agent is talking.
 */
export function penFeedback(letters: number, stepMs = 90, agentSpeaking = false, startMs = 0): void {
  if (typeof document !== "undefined" && document.hidden) return;
  try {
    navigator.vibrate?.(12);
  } catch {
    /* not a phone */
  }
  if (!soundOn() || agentSpeaking || letters <= 0) return;
  const c = audio();
  if (!c) return;
  const n = Math.min(letters, 16);
  for (let i = 0; i < n; i++) tick(c, c.currentTime + (startMs + i * stepMs) / 1000, 0.05 + Math.random() * 0.02);
}

/** Two short buzzes: the customer said yes and the form is made. */
export function yesFeedback(): void {
  try {
    navigator.vibrate?.([18, 60, 18]);
  } catch {
    /* not a phone */
  }
}
