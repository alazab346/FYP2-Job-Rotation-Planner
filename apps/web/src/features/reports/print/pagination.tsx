import type { ReactNode, RefObject } from "react";
import { cn } from "@/lib/utils";
import type { SectionSpec } from "./sections";
import { whole, type Piece } from "./usePagination";

/** One section, or one part of a split section. */
export function SectionPiece({ piece, measuring = false }: { piece: Piece; measuring?: boolean }) {
  const { spec, number, continued } = piece;
  const rows = spec.table?.rows.slice(piece.rowStart, piece.rowEnd) ?? [];
  return (
    <section data-key={spec.key} className="report-section">
      <div data-part="title" className="flow-root">
        <h2 className="mb-1 flex items-baseline gap-2 border-b pb-1 text-[15px] font-extrabold">
          <span className="text-accent-foreground tabular-nums">{number}.</span>
          {spec.title}
          {continued && <span className="text-[11px] font-semibold text-muted-foreground">(continued)</span>}
        </h2>
        {!continued && spec.subtitle && <p className="mb-3 text-[11px] text-muted-foreground">{spec.subtitle}</p>}
        {continued && <div className="h-2" />}
      </div>
      {measuring && (
        // continued-title variant, measured separately
        <div data-part="title-continued" className="flow-root">
          <h2 className="mb-1 flex items-baseline gap-2 border-b pb-1 text-[15px] font-extrabold">
            <span>{number}.</span>
            {spec.title}
            <span className="text-[11px] font-semibold">(continued)</span>
          </h2>
          <div className="h-2" />
        </div>
      )}
      {piece.showIntro && spec.intro && (
        <div data-part="intro" className="flow-root">
          {spec.intro}
        </div>
      )}
      {spec.table && rows.length > 0 && (
        <table data-part="table" className={spec.table.className}>
          {spec.table.colgroup}
          <thead data-part="thead">{spec.table.head}</thead>
          <tbody>
            {rows.map((r) => (
              <RowWrapper key={r.key}>{r.node}</RowWrapper>
            ))}
          </tbody>
        </table>
      )}
      {piece.showAfter && spec.after && (
        <div data-part="after" className="flow-root">
          {spec.after}
        </div>
      )}
    </section>
  );
}

function RowWrapper({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/** Invisible copy of every section at the real width, used for measuring. */
export function MeasureLayer({ layerRef, specs, header }: { layerRef: RefObject<HTMLDivElement | null>; specs: SectionSpec[]; header: ReactNode }) {
  return (
    <div
      ref={layerRef}
      aria-hidden
      className="report-measure pointer-events-none invisible absolute top-0 -left-[10000px] text-[12px] leading-snug print:hidden"
    >
      <div data-part="ruler" className="report-content-height" />
      <div data-part="header" className="flow-root">
        {header}
      </div>
      {specs.map((spec, i) => (
        <SectionPiece key={spec.key} piece={whole(spec, i + 1)} measuring />
      ))}
    </div>
  );
}

/** One A4 sheet: content area plus footer with page number. */
export function A4Page({ index, total, children }: { index: number; total: number; children: ReactNode }) {
  return (
    <div className="a4-page">
      <div className="report-content-height flex flex-col">{children}</div>
      <footer className="a4-footer">
        <span>Job Rotation &amp; Multi-Skill Development Planner · HICOM Engineering FYP pilot · Synthetic data</span>
        <span className="tabular-nums">
          Page {index + 1} of {total}
        </span>
      </footer>
    </div>
  );
}

/** Sections placed on one page. `leadingGap`: page 1, where the report header comes first. */
export function PiecesOnPage({ pieces, leadingGap = false }: { pieces: Piece[]; leadingGap?: boolean }) {
  return (
    <>
      {pieces.map((piece, i) => (
        <div key={`${piece.spec.key}-${piece.rowStart}-${piece.continued}`} className={cn((i > 0 || leadingGap) && "mt-[22px]")}>
          <SectionPiece piece={piece} />
        </div>
      ))}
    </>
  );
}
