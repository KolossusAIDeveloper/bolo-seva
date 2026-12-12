import { useSyncExternalStore } from "react";

/**
 * Two live facts about the voice, for the orb and the read-back glow to show:
 *  - how loud the microphone is right now (0..1, an RMS level), read every frame
 *    without re-rendering, and
 *  - whether the agent's voice is playing.
 * Nothing here records or keeps audio: the recorders already measure the level
 * for their silence detectors and pass the number on.
 */

let level = 0;
let speaking = false;
const listeners = new Set<() => void>();

/** The latest microphone level, as an RMS of one block (speech is roughly 0.02–0.3). */
export function setMicLevel(rms: number): void {
  level = Number.isFinite(rms) ? Math.max(0, rms) : 0;
}

/** The level scaled to 0..1 for drawing, with quiet speech still visible. */
export function micLevel(): number {
  return Math.min(1, Math.sqrt(level * 6));
}

export function setSpeaking(on: boolean): void {
  if (on === speaking) return;
  speaking = on;
  listeners.forEach((f) => f());
}

export function isSpeaking(): boolean {
  return speaking;
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** True while the agent's voice is playing. */
export function useSpeaking(): boolean {
  return useSyncExternalStore(subscribe, () => speaking, () => false);
}
