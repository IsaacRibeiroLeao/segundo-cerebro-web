import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("app/tokens.css", "utf8");
const palettes = [...css.matchAll(/\{[^{}]*--paper:[^{}]*\}/g)].map(([block]) =>
  Object.fromEntries([...block.matchAll(/--([a-z-]+): #([0-9a-f]{6})/g)].map(([, key, hex]) => [key, hex])),
);

function luminance(hex: string) {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

it("keeps the system and manual dark palettes aligned", () => {
  expect(palettes).toHaveLength(3);
  expect(palettes[1]).toEqual(palettes[2]);
});

it("keeps interface text readable on shared backgrounds", () => {
  for (const palette of palettes) {
    for (const foreground of ["ink", "muted", "accent", "danger"]) {
      for (const background of ["paper", "card", "accent-soft"]) {
        const a = luminance(palette[foreground]);
        const b = luminance(palette[background]);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        expect(ratio, foreground + " / " + background).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});
