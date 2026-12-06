/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Vitest stubs CSS imports to an empty string, so the stylesheet and the Vite config are read as plain text.
const css = readFileSync(new URL("./index.css", import.meta.url), "utf8");
const viteConfig = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");

// Every component source (raw text), without importing the code itself.
const sources = import.meta.glob("./**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const components = Object.entries(sources).filter(([path]) => !/\.test\./.test(path));

describe("typography system", () => {
  it("defines the three roles as tokens: serif headings, interface sans, clean data face", () => {
    expect(css).toMatch(/--font-heading:\s*'Libre Baskerville'/);
    expect(css).toMatch(/--font-serif:\s*'Libre Baskerville'/);
    expect(css).toMatch(/--font-sans:\s*'DM Sans'/);
    expect(css).toMatch(/--font-data:\s*'Manrope'/);
  });
  it("loads the web fonts from the one font host the Content-Security-Policy allows, with display=swap", () => {
    expect(css).toMatch(/@import url\('https:\/\/fonts\.googleapis\.com\/css2\?[^']*Libre\+Baskerville:wght@400;700[^']*display=swap'\)/);
    expect(viteConfig).toContain("https://fonts.googleapis.com");
  });
  it("headings take the serif from one base rule (not per page)", () => {
    expect(css).toMatch(/h1,\s*h2,\s*h3\s*\{[^}]*font-heading/s);
  });
  it("no component declares its own font-family inline or in CSS (fonts come only from the tokens)", () => {
    expect(components.filter(([, text]) => /fontFamily|font-family:/.test(text)).map(([path]) => path)).toEqual([]);
  });
  it("numeric data never uses the serif heading face", () => {
    const offenders = components
      .filter(([path]) => path.endsWith(".tsx"))
      .flatMap(([path, text]) => text.split("\n").map((line, i) => ({ path, line, i })))
      .filter(({ line }) => /font-heading/.test(line) && /tabular-nums/.test(line));
    expect(offenders.map((o) => `${o.path}:${o.i + 1}`)).toEqual([]);
  });
});
