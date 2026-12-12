import { describe, expect, it } from "vitest";

import { readBackOrder, readingAt } from "@/lib/readBack";

const labels = {
  full_name: { en: "Full Name", gu: "પૂરું નામ" },
  father_name: { en: "Father's Name", gu: "પિતાનું નામ" },
  name: { en: "Name" },
  mobile: { en: "Mobile Number", gu: "મોબાઇલ નંબર" },
  dob: { en: "Date of Birth", gu: "જન્મ તારીખ" },
};

describe("readBackOrder", () => {
  it("finds the boxes in the order they are said", () => {
    const text = "Please check: Mobile Number: 9876543210; Full Name: RAMESH PATEL; Date of Birth: 17/04/1991. Correct?";
    expect(readBackOrder(text, labels).map((m) => m.field)).toEqual(["mobile", "full_name", "dob"]);
  });

  it("reads Gujarati labels", () => {
    const text = "તપાસો: પૂરું નામ: RAMESH PATEL; જન્મ તારીખ: 17/04/1991. બરાબર?";
    expect(readBackOrder(text, labels).map((m) => m.field)).toEqual(["full_name", "dob"]);
  });

  it("does not take a short label inside a longer one", () => {
    const text = "Father's Name: MOHAN; Full Name: RAMESH";
    const fields = readBackOrder(text, labels).map((m) => m.field);
    expect(fields).toEqual(["father_name", "full_name"]);
    expect(fields).not.toContain("name");
  });

  it("gives positions as fractions of the sentence", () => {
    const text = "Full Name: A; Mobile Number: 1";
    const marks = readBackOrder(text, labels);
    expect(marks[0]).toEqual({ field: "full_name", at: 0 });
    expect(marks[1]!.at).toBeCloseTo(text.indexOf("Mobile") / text.length);
  });

  it("finds nothing in a sentence with no labels", () => {
    expect(readBackOrder("Shall I make the form?", labels)).toEqual([]);
    expect(readBackOrder("", labels)).toEqual([]);
  });
});

describe("readingAt", () => {
  const marks = [
    { field: "a", at: 0.1 },
    { field: "b", at: 0.5 },
  ];
  it("is null before the first label is reached", () => {
    expect(readingAt(marks, 100, 0)).toBeNull();
  });
  it("moves to the next box as time passes", () => {
    // 13 characters a second: 100 characters take about 7.7 s.
    expect(readingAt(marks, 100, 1000)).toBe("a");
    expect(readingAt(marks, 100, 4000)).toBe("b");
  });
  it("follows a slower voice", () => {
    expect(readingAt(marks, 100, 4000, 0.5)).toBe("a");
  });
});
