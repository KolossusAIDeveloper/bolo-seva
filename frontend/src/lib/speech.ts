import { api } from "@/lib/api";
import type { LanguageCode } from "@/lib/contracts";
import { setSpeaking, setSpeechProgress } from "@/lib/voiceSignal";

/**
 * Browser speech: the keyless path (docs/design-rules.md).
 * Speech out uses speechSynthesis. Speech in uses webkitSpeechRecognition,
 * which works in Chrome and Edge. Every call degrades quietly when the browser
 * lacks the API, so the caller can fall back to tapping an answer.
 */

/*
 * Server voice (Sarvam). When the server says it has a voice provider, speak()
 * plays the server's audio, and falls back to the browser's voice if that call
 * fails. Every speak() replaces the one before; stopSpeaking() stops both kinds.
 */
let serverVoice = false;
let playing: HTMLAudioElement | null = null;
let playingUrl: string | null = null;
let turn = 0;

/** How fast the agent speaks. "slow" is for accessibility mode (lib/a11y.ts). */
export const SPEECH_RATE = { normal: 0.95, slow: 0.75 } as const;
let rate: number = SPEECH_RATE.normal;

/** Change the speaking rate for every reply from now on (kept between 0.5 and 1.5). */
export function setSpeechRate(next: number): void {
  rate = Number.isFinite(next) ? Math.min(1.5, Math.max(0.5, next)) : SPEECH_RATE.normal;
  // A server reply that is playing right now slows down too.
  if (playing) playing.playbackRate = rate / SPEECH_RATE.normal;
}

export const speechRate = (): number => rate;

/** Called by the desk once it knows whether the server has a voice provider. */
export function setServerVoice(on: boolean): void {
  serverVoice = on;
}

function stopServerAudio(): void {
  setSpeaking(false);
  playing?.pause();
  playing = null;
  if (playingUrl) URL.revokeObjectURL(playingUrl);
  playingUrl = null;
}

async function speakViaServer(text: string, lang: LanguageCode, mine: number): Promise<void> {
  const res = await api.textToSpeech(text, lang).catch(() => null);
  if (mine !== turn) return; // a newer speak() or a stop happened meanwhile
  if (!res) {
    browserSpeak(text, lang);
    return;
  }
  playingUrl = URL.createObjectURL(res.audio);
  playing = new Audio(playingUrl);
  // The server's recording is at normal speed; 1 keeps it as it is.
  playing.playbackRate = rate / SPEECH_RATE.normal;
  playing.onended = stopServerAudio;
  const audio = playing;
  playing.onplaying = () => {
    setSpeaking(true);
    setSpeechProgress(() => (audio.duration > 0 && Number.isFinite(audio.duration) ? audio.currentTime / audio.duration : null));
  };
  await playing.play().catch(() => browserSpeak(text, lang)); // autoplay blocked: use the browser voice
}

export function speak(text: string, lang: LanguageCode): boolean {
  const mine = ++turn;
  stopServerAudio();
  if (serverVoice) {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* nothing is speaking */
    }
    void speakViaServer(text, lang, mine);
    return true;
  }
  return browserSpeak(text, lang);
}

/** The part of a voice the choice below reads. A real SpeechSynthesisVoice fits it. */
interface VoiceLike { lang: string }

/**
 * Which voice and language tag the browser should speak `lang` with.
 *
 * Many computers have no Marathi voice, and a browser then stays silent or
 * reads Devanagari with an English voice. Hindi is written in the same script,
 * so a Hindi voice reads Marathi text understandably: it stands in when no
 * Marathi voice is installed. Every other language keeps the browser's own choice.
 */
export function browserVoiceFor<V extends VoiceLike>(lang: LanguageCode, voices: readonly V[]): { lang: string; voice: V | null } {
  if (lang !== "mr-IN") return { lang, voice: null };
  const find = (prefix: string) => voices.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(prefix)) ?? null;
  const marathi = find("mr");
  if (marathi) return { lang, voice: marathi };
  const hindi = find("hi");
  return hindi ? { lang: "hi-IN", voice: hindi } : { lang, voice: null };
}

/** Set the language (and, for Marathi, the voice) of one utterance. */
export function applyBrowserVoice(u: SpeechSynthesisUtterance, lang: LanguageCode): void {
  const choice = browserVoiceFor(lang, window.speechSynthesis.getVoices?.() ?? []);
  u.lang = choice.lang;
  if (choice.voice) u.voice = choice.voice;
}

/**
 * A long line in pieces of at most this many characters. Chrome stops a long
 * utterance after about fifteen seconds without a word, so a read-back of a
 * whole part was cut off before its last box (test of 12 December 2026).
 */
const PIECE_CHARS = 160;

/** The line split at its own pauses (";", ".", "।", "?", "!", ","), each piece short enough to be said whole. */
export function speechPieces(text: string, max = PIECE_CHARS): string[] {
  const parts = text.match(/[^;.।?!,]+[;.।?!,]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const part of parts) {
    if (cur && (cur + part).length > max) {
      out.push(cur);
      cur = "";
    }
    if (part.length > max) {
      // No pause inside: cut at spaces.
      for (const word of part.split(/(?<=\s)/)) {
        if (cur && (cur + word).length > max) {
          out.push(cur);
          cur = "";
        }
        cur += word;
      }
    } else cur += part;
  }
  if (cur.trim()) out.push(cur);
  return out.filter((x) => x.trim());
}

/**
 * Say a line with the browser's voice, piece by piece, and tell the read-back glow
 * where it is: the word being said when the voice reports words, else an estimate
 * inside the piece being said. `onEnd` is called once, when the last piece ended,
 * was cancelled or could not be spoken.
 */
let pieceLine = 0;

export function speakPieces(text: string, lang: LanguageCode, onEnd?: () => void): boolean {
  let ended = false;
  const mine = ++pieceLine;
  const end = () => {
    if (ended) return;
    ended = true;
    // A line cancelled by a newer one ends late: it must not say the newer one stopped.
    if (mine === pieceLine) setSpeaking(false);
    onEnd?.();
  };
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    end();
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const pieces = speechPieces(text);
    const total = pieces.reduce((n, x) => n + x.length, 0) || 1;
    let offset = 0;
    let pieceLen = 0;
    let pieceStart = 0;
    let word: number | null = null;
    const read = () => {
      const inPiece = word ?? Math.min(pieceLen, ((performance.now() - pieceStart) / 1000) * 13 * (rate / SPEECH_RATE.normal));
      return (offset + inPiece) / total;
    };
    pieces.forEach((piece, i) => {
      const u = new SpeechSynthesisUtterance(piece);
      applyBrowserVoice(u, lang);
      u.rate = rate;
      const before = pieces.slice(0, i).reduce((n, x) => n + x.length, 0);
      u.onstart = () => {
        offset = before;
        pieceLen = piece.length;
        pieceStart = performance.now();
        word = null;
        setSpeaking(true);
        setSpeechProgress(read);
      };
      u.onboundary = (e) => {
        if (typeof e.charIndex === "number") word = e.charIndex;
      };
      u.onerror = end;
      if (i === pieces.length - 1) u.onend = end;
      synth.speak(u);
    });
    if (!pieces.length) end();
    return true;
  } catch {
    end();
    return false;
  }
}

function browserSpeak(text: string, lang: LanguageCode): boolean {
  return speakPieces(text, lang);
}

/** Stop any speech now. Called when the customer presses the mic (barge-in). */
export function stopSpeaking(): void {
  turn += 1;
  stopServerAudio();
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* nothing is speaking */
  }
}

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = (): boolean => recognitionCtor() !== null;

export interface Listener {
  stop: () => void;
  abort: () => void;
}

/** Start listening. Partial text streams to onPartial; the final text goes to onFinal once. */
export function listen(
  lang: LanguageCode,
  handlers: { onPartial: (text: string) => void; onFinal: (text: string) => void; onError: (code: string) => void },
): Listener | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  let finalText = "";
  rec.onresult = (e) => {
    let interim = "";
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i]!;
      if (r.isFinal) finalText += r[0]!.transcript;
      else interim += r[0]!.transcript;
    }
    handlers.onPartial(finalText + interim);
  };
  rec.onerror = (e) => handlers.onError(e.error);
  rec.onend = () => handlers.onFinal(finalText.trim());
  try {
    rec.start();
  } catch {
    return null;
  }
  return { stop: () => rec.stop(), abort: () => rec.abort() };
}
