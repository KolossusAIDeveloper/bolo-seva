import { useEffect, useRef, useState } from "react";

import type { LanguageCode } from "@/lib/contracts";
import type { Message } from "@/features/desk/conversation/reducer";

/**
 * The scam shield. When the agent gives its scam warning (the customer said
 * "OTP", a PIN, a scam call…; docs/design-rules.md §2), the screen dims, a
 * shield closes over it and the 1930 helpline is shown large, with a button
 * that calls it on a phone. A hard stop, felt as well as heard.
 *
 * The warning is recognised from its own words: in every language the backend
 * says it with "OTP" and "1930" (backend/app/agent/strings.py). The agent goes
 * on with its question underneath; "continue" just closes the shield.
 */

const TEXT: Record<"gu" | "hi" | "mr" | "en", { title: string; body: string; call: string; ok: string }> = {
  gu: { title: "OTP કોઈને આપશો નહીં", body: "બોલો સેવા ક્યારેય OTP, PIN, પાસવર્ડ કે પૈસા માગતું નથી.", call: "છેતરપિંડી થઈ? 1930 પર ફોન કરો", ok: "સમજાયું, આગળ વધો" },
  hi: { title: "OTP किसी को न दें", body: "बोलो सेवा कभी OTP, PIN, पासवर्ड या पैसे नहीं माँगती।", call: "ठगी हुई? 1930 पर फ़ोन करें", ok: "समझ गए, आगे बढ़ें" },
  mr: { title: "OTP कोणालाही देऊ नका", body: "बोलो सेवा कधीही OTP, PIN, पासवर्ड किंवा पैसे मागत नाही.", call: "फसवणूक झाली? 1930 वर फोन करा", ok: "समजले, पुढे चला" },
  en: { title: "Never share your OTP", body: "Bolo Seva never asks for an OTP, a PIN, a password or money.", call: "Cheated? Call 1930", ok: "I understand, continue" },
};

/** True for the agent's scam warning, in any language. */
export function isScamWarning(text: string | undefined | null): boolean {
  return !!text && text.includes("1930") && /\bOTP\b/.test(text);
}

export function ScamShield({ messages, language }: { messages: Message[]; language: LanguageCode | null }) {
  const last = [...messages].reverse().find((x) => x.who === "agent");
  const warning = last && isScamWarning(last.text.en) ? last.id : null;
  const [closed, setClosed] = useState<number | null>(null);
  const ok = useRef<HTMLButtonElement>(null);
  const open = warning != null && closed !== warning;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    ok.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setClosed(warning);
    window.addEventListener("keydown", onKey);
    try {
      navigator.vibrate?.([60, 40, 60]);
    } catch {
      /* not a phone */
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open, warning]);

  if (!open) return null;
  const t = TEXT[(language?.slice(0, 2) as keyof typeof TEXT) ?? "gu"] ?? TEXT.gu;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center p-4">
      <div aria-hidden="true" className="shield-dim absolute inset-0 bg-ink-deep/75 backdrop-blur-[2px]" onClick={() => setClosed(warning)} />
      <div role="alertdialog" aria-modal="true" aria-labelledby="shield-title" aria-describedby="shield-body" className="shield-card relative grid w-full max-w-md justify-items-center gap-4 rounded-3xl bg-surface p-6 text-center text-ink shadow-lift sm:p-8">
        <svg className="shield-icon h-24 w-24 text-danger" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6l-8-3z" fill="rgb(var(--c-danger) / .12)" />
          <path d="M9 9l6 6M15 9l-6 6" strokeWidth="2.4" />
        </svg>
        <h2 id="shield-title" className="font-display text-[1.75rem] font-bold leading-tight sm:text-[2rem]">{t.title}</h2>
        <p id="shield-body" className="text-lg leading-relaxed text-ink-2">{t.body}</p>
        <a href="tel:1930" className="inline-flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-danger px-5 text-lg font-bold text-bg">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
          </svg>
          {t.call}
        </a>
        <button ref={ok} type="button" onClick={() => setClosed(warning)} className="min-h-[56px] w-full rounded-2xl bg-coral px-5 text-lg font-semibold text-navy">
          {t.ok}
        </button>
      </div>
    </div>
  );
}
