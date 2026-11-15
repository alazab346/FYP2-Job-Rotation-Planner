// A4 pagination logic for the printable report.
// 1. Every section is rendered off-screen at the real content width and measured.
// 2. Sections are packed onto pages: a section that fits goes on the current page,
//    otherwise it moves WHOLE to the next page. Only a section taller than a full
//    page is split, and only between table rows (header repeated, "(continued)").
// The same pages are shown on screen and printed, so the preview is the printout.
import { useLayoutEffect, useRef, useState } from "react";
import type { SectionSpec } from "./sections";

/** Gap between sections on a page, px (matches mt-[22px] in PiecesOnPage). */
export const SECTION_GAP = 22;

export interface Measure {
  title: number;
  titleContinued: number;
  intro: number;
  thead: number;
  rows: number[];
  tableTail: number;
  after: number;
}

export interface Piece {
  spec: SectionSpec;
  number: number;
  continued: boolean;
  showIntro: boolean;
  rowStart: number;
  rowEnd: number;
  showAfter: boolean;
}

export const whole = (spec: SectionSpec, number: number): Piece => ({
  spec,
  number,
  continued: false,
  showIntro: true,
  rowStart: 0,
  rowEnd: spec.table?.rows.length ?? 0,
  showAfter: true,
});

function measureSection(el: HTMLElement): Measure {
  const h = (part: string) => (el.querySelector(`[data-part="${part}"]`) as HTMLElement | null)?.getBoundingClientRect().height ?? 0;
  const table = el.querySelector('[data-part="table"]') as HTMLElement | null;
  let thead = 0;
  let tableTail = 0;
  const rows: number[] = [];
  if (table) {
    const tableRect = table.getBoundingClientRect();
    const theadRect = (table.querySelector("thead") as HTMLElement).getBoundingClientRect();
    thead = theadRect.bottom - tableRect.top;
    let prev = theadRect.bottom;
    for (const tr of table.querySelectorAll("tbody > tr")) {
      const r = tr.getBoundingClientRect();
      rows.push(r.bottom - prev); // includes border-spacing above the row
      prev = r.bottom;
    }
    tableTail = tableRect.bottom - prev;
  }
  return { title: h("title"), titleContinued: h("title-continued"), intro: h("intro"), thead, rows, tableTail, after: h("after") };
}

export function paginate(specs: SectionSpec[], measures: Map<string, Measure>, pageHeight: number, headerHeight: number): Piece[][] {
  const pages: Piece[][] = [[]];
  let used = headerHeight;
  const page = () => pages[pages.length - 1];
  const newPage = () => {
    pages.push([]);
    used = 0;
  };
  const gap = () => (used > 0 ? SECTION_GAP : 0);

  specs.forEach((spec, index) => {
    const number = index + 1;
    const m = measures.get(spec.key)!;
    const rowsTotal = m.rows.reduce((a, b) => a + b, 0);
    const tableTotal = spec.table && m.rows.length ? m.thead + rowsTotal + m.tableTail : 0;
    const full = m.title + m.intro + tableTotal + m.after;

    // 1. Fits on the current page.
    if (used + gap() + full <= pageHeight) {
      used += gap() + full;
      page().push(whole(spec, number));
      return;
    }
    // 2. Fits on a page of its own: move it whole to the next page (never cut).
    if (full <= pageHeight || !spec.table || m.rows.length === 0) {
      if (used > 0) newPage();
      used = full;
      page().push(whole(spec, number));
      return;
    }
    // 3. Longer than a page: split between table rows.
    const firstChunk = m.title + m.intro + m.thead + (m.rows[0] ?? 0);
    if (used + gap() + firstChunk > pageHeight) newPage();
    used += gap() + m.title + m.intro + m.thead;
    let start = 0;
    let continued = false;
    for (let i = 0; i < m.rows.length; i++) {
      const placedNothing = i === start;
      if (used + m.rows[i] > pageHeight && !placedNothing) {
        page().push({ spec, number, continued, showIntro: !continued, rowStart: start, rowEnd: i, showAfter: false });
        newPage();
        continued = true;
        start = i;
        used = m.titleContinued + m.thead;
      }
      used += m.rows[i];
    }
    used += m.tableTail;
    const afterFits = used + m.after <= pageHeight;
    page().push({ spec, number, continued, showIntro: !continued, rowStart: start, rowEnd: m.rows.length, showAfter: afterFits });
    if (!afterFits && spec.after) {
      newPage();
      used = m.titleContinued + m.after;
      page().push({ spec, number, continued: true, showIntro: false, rowStart: 0, rowEnd: 0, showAfter: true });
    }
  });
  return pages.filter((p, i) => p.length > 0 || i === 0);
}

/** Measures the sections rendered in the (invisible) MeasureLayer and returns the pages. */
export function usePagination(specs: SectionSpec[]) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<{ specs: SectionSpec[]; pages: Piece[][] } | null>(null);

  useLayoutEffect(() => {
    let cancelled = false;
    const run = () => {
      const layer = layerRef.current;
      if (!layer || cancelled) return;
      const pageHeight = (layer.querySelector('[data-part="ruler"]') as HTMLElement).getBoundingClientRect().height;
      const headerHeight = (layer.querySelector('[data-part="header"]') as HTMLElement).getBoundingClientRect().height;
      const measures = new Map<string, Measure>();
      layer.querySelectorAll<HTMLElement>("section[data-key]").forEach((el) => measures.set(el.dataset.key!, measureSection(el)));
      // 4px safety margin against sub-pixel rounding between measuring and rendering.
      setResult({ specs, pages: paginate(specs, measures, pageHeight - 4, headerHeight) });
    };
    // Fonts change text metrics: measure once they are ready.
    document.fonts.ready.then(() => setTimeout(run, 0)); // not rAF: it never fires in background tabs
    return () => {
      cancelled = true;
    };
  }, [specs]);

  return { layerRef, pages: result && result.specs === specs ? result.pages : null };
}
