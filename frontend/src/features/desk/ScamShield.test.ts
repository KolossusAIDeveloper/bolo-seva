import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { isScamWarning } from "@/features/desk/ScamShield";

/** The warning exactly as the backend says it (backend/app/agent/strings.py). */
function backendWarnings(): string[] {
  const src = readFileSync(new URL("../../../../backend/app/agent/strings.py", import.meta.url), "utf8");
  const at = src.indexOf("1930 is the national cyber-crime helpline");
  const block = src.slice(at, src.indexOf("},", at));
  return [...block.matchAll(/"(gu|hi|mr|en)": "([^"]+)"/g)].map((m) => m[2]!);
}

describe("isScamWarning", () => {
  it("recognises the backend's warning in all four languages", () => {
    const lines = backendWarnings();
    expect(lines).toHaveLength(4);
    for (const line of lines) expect(isScamWarning(line)).toBe(true);
  });

  it("does not fire on ordinary questions", () => {
    expect(isScamWarning("તમારો મોબાઇલ નંબર કહો.")).toBe(false);
    expect(isScamWarning("Tell me your date of birth: 17 April 1930?")).toBe(false);
    expect(isScamWarning("We never ask for an OTP.")).toBe(false);
    expect(isScamWarning(undefined)).toBe(false);
  });
});
