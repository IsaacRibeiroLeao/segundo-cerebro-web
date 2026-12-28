import { expect, it } from "vitest";
import { excerpt, limit, wrap } from "@/lib/client/reflection-card";

it("keeps short reflections and normalizes breaks for the card", () => {
  expect(excerpt("  Fé\n e  confiança. ")).toBe("Fé e confiança.");
  expect(excerpt("a".repeat(limit))).toHaveLength(limit);
});

it("marks shortened excerpts and avoids a broken emoji at the limit", () => {
  const text = excerpt("a".repeat(limit - 2) + "🌱 florescer");
  expect(text).toBe("a".repeat(limit - 2) + "…");
  expect(excerpt("uma palavra ".repeat(50)).length).toBeLessThanOrEqual(limit);
});

it("wraps by measured width, even for a single long word", () => {
  const lines = wrap("uma reflexão comprida", line => line.length <= 8);
  expect(lines).toEqual(["uma", "reflexão", "comprida"]);
  expect(wrap("esperança", line => line.length <= 4)).toEqual(["espe", "ranç", "a"]);
});
