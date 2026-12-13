import { describe, expect, it } from "vitest";
import { speechPieces } from "@/lib/speech";
import { readBackOrder, readingAtFraction } from "@/lib/readBack";

const READ_BACK =
  "ભાગ ૨ / ૨: તેમનો IFSC કોડ: SBIN0005678; તેમનો ખાતા નંબર: 99887766554; મોકલવાની રકમ (₹): ₹૫,૦૦૦; તમારો મોબાઇલ નંબર: ૯૯૮૬૮૮૭૭૯૮. આ ભાગ બરાબર છે?";

describe("speechPieces: a long line said in pieces, so the browser does not cut it off", () => {
  it("keeps every word, in order", () => {
    const pieces = speechPieces(READ_BACK, 60);
    expect(pieces.join("")).toBe(READ_BACK);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) expect(p.length).toBeLessThanOrEqual(60);
  });
  it("leaves a short line whole", () => {
    expect(speechPieces("ફોર્મ તૈયાર છે.")).toEqual(["ફોર્મ તૈયાર છે."]);
  });
  it("cuts a line with no pause at its spaces", () => {
    const long = "એક ".repeat(100).trim();
    const pieces = speechPieces(long, 40);
    expect(pieces.join("")).toBe(long);
    for (const p of pieces) expect(p.length).toBeLessThanOrEqual(40);
  });
});

describe("readingAtFraction: the box lit follows the voice's own place", () => {
  const labels = {
    beneficiary_ifsc: { gu: "તેમનો IFSC કોડ" },
    beneficiary_account_no: { gu: "તેમનો ખાતા નંબર" },
    amount: { gu: "મોકલવાની રકમ (₹)" },
    mobile: { gu: "તમારો મોબાઇલ નંબર" },
  };
  const marks = readBackOrder(READ_BACK, labels);
  it("lights one box at a time, in the order said, up to the last", () => {
    expect(marks.map((m) => m.field)).toEqual(["beneficiary_ifsc", "beneficiary_account_no", "amount", "mobile"]);
    expect(readingAtFraction(marks, 0.01)).toBeNull();
    expect(readingAtFraction(marks, (marks[1]?.at ?? 0) + 0.01)).toBe("beneficiary_account_no");
    expect(readingAtFraction(marks, 1)).toBe("mobile");
  });
});
