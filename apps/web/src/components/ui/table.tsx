import * as React from "react"
import { cn } from "cn"

/**
 * Copies each column's header text into data-label on its body cells, so that
 * on phones (see "Stacked tables" in index.css) every row can be shown as a
 * card of "Label  value" lines. Re-runs when rows change.
 */
function useStackedLabels(ref: React.RefObject<HTMLTableElement | null>, enabled: boolean) {
  React.useLayoutEffect(() => {
    const table = ref.current
    if (!table || !enabled) return
    const apply = () => {
      const headRow = table.tHead?.rows[table.tHead.rows.length - 1]
      if (!headRow) return
      const labels: string[] = []
      for (const th of Array.from(headRow.cells)) {
        const text = (th.textContent ?? "").replace(/\s+/g, " ").trim()
        for (let i = 0; i < th.colSpan; i++) labels.push(text)
      }
      for (const body of Array.from(table.tBodies)) {
        for (const row of Array.from(body.rows)) {
          let col = 0
          for (const cell of Array.from(row.cells)) {
            const label = labels[col] ?? ""
            if (cell.colSpan > 1) cell.setAttribute("data-cell", "span")
            else if (label === "#") cell.setAttribute("data-cell", "rownum")
            else if (label === "") cell.setAttribute("data-cell", "actions")
            else {
              cell.setAttribute("data-cell", "value")
              if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label)
            }
            col += cell.colSpan
          }
        }
      }
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(table, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [ref, enabled])
}

/** Cards are used on phones, and on any screen where the table would not fit its container. */
const PHONE_WIDTH = 640
/** From this window width up the sidebar is shown and tables stay tables. */
const DESKTOP_WIDTH = 1024

/**
 * Switches data-stacked between "on" (rows shown as cards, see index.css) and
 * "off" (normal table) as the container resizes. A table is stacked when its
 * container is narrower than a phone, or, on phones and tablets, narrower than
 * the table's own minimum width (its min-w-[…] class), so tables there never
 * need sideways scrolling.
 */
function useStackedMode(
  tableRef: React.RefObject<HTMLTableElement | null>,
  containerRef: React.RefObject<HTMLDivElement | null>,
  enabled: boolean,
) {
  React.useLayoutEffect(() => {
    const table = tableRef.current
    const container = containerRef.current
    if (!table || !container || !enabled) return
    let naturalMinWidth = 0
    const measure = () => {
      if (table.dataset.stacked !== "on") naturalMinWidth = parseFloat(getComputedStyle(table).minWidth) || 0
      const width = container.clientWidth
      // On laptops and desktops keep real tables (comparing rows matters more); cards are for touch-size screens.
      const touchSizeScreen = window.innerWidth < DESKTOP_WIDTH
      table.dataset.stacked = width < PHONE_WIDTH || (touchSizeScreen && width < naturalMinWidth) ? "on" : "off"
    }
    measure()
    // Re-check when the container resizes, the window resizes, or rows change
    // (rows can change the table's minimum width, e.g. after loading).
    const resize = new ResizeObserver(measure)
    resize.observe(container)
    const mutations = new MutationObserver(measure)
    mutations.observe(table, { childList: true, subtree: true })
    window.addEventListener("resize", measure)
    const late = window.setTimeout(measure, 0)
    return () => {
      resize.disconnect()
      mutations.disconnect()
      window.removeEventListener("resize", measure)
      window.clearTimeout(late)
    }
  }, [tableRef, containerRef, enabled])
}

/**
 * Table. Rows become stacked cards when the table doesn't fit (phones, narrow
 * tablets). Pass `stacked={false}` to keep a sideways-scrolling table instead.
 */
function Table({ className, stacked = true, ...props }: React.ComponentProps<"table"> & { stacked?: boolean }) {
  const ref = React.useRef<HTMLTableElement>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  useStackedLabels(ref, stacked)
  useStackedMode(ref, containerRef, stacked)
  return (
    <div
      ref={containerRef}
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        ref={ref}
        data-slot="table"
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground select-none [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
