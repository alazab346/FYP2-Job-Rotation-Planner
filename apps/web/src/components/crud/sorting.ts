import { useMemo, useState } from "react";

export type SortDirection = "asc" | "desc";
export type SortValue = string | number | boolean | null | undefined;
export interface SortState<K extends string> {
  key: K;
  direction: SortDirection;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function compare(a: SortValue, b: SortValue): number {
  // Empty values always go last, whatever the direction.
  const aEmpty = a === null || a === undefined || a === "";
  const bEmpty = b === null || b === undefined || b === "";
  if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return collator.compare(String(a), String(b));
}

/**
 * Client-side column sorting. Click cycle per column: ascending → descending → off.
 * When off, rows keep the order they arrive in (e.g. ranking or "active first").
 * The sort is stable, so equal values keep their previous order.
 */
export function useSort<T, K extends string>(
  rows: T[],
  accessors: Record<K, (row: T) => SortValue>,
  initial: SortState<K> | null = null,
) {
  const [sort, setSort] = useState<SortState<K> | null>(initial);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const get = accessors[sort.key];
    const factor = sort.direction === "asc" ? 1 : -1;
    return rows
      .map((row, index) => ({ row, index, value: get(row) }))
      .sort((a, b) => {
        const emptyA = a.value === null || a.value === undefined || a.value === "";
        const emptyB = b.value === null || b.value === undefined || b.value === "";
        if (emptyA !== emptyB) return emptyA ? 1 : -1;
        return compare(a.value, b.value) * factor || a.index - b.index;
      })
      .map((x) => x.row);
    // accessors are recreated each render; the sort key/direction and rows are what matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);

  function toggle(key: K) {
    setSort((current) => {
      if (!current || current.key !== key) return { key, direction: "asc" };
      if (current.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  }

  return { sorted, sort, toggle, reset: () => setSort(null) };
}
