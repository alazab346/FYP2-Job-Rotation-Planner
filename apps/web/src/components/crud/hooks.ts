import { useMemo, useState } from "react";
import { toast } from "sonner";

/** Search + "show inactive" filtering, sorted by name. */
export function useListFilter<T extends { name: string; isActive: boolean }>(
  rows: T[] | undefined,
  extraText?: (row: T) => string,
) {
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (rows ?? [])
      .filter((row) => showInactive || row.isActive)
      .filter((row) => !term || `${row.name} ${extraText?.(row) ?? ""}`.toLowerCase().includes(term))
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name));
  }, [rows, search, showInactive, extraText]);

  return { search, setSearch, showInactive, setShowInactive, visible };
}

/** Which record (if any) the create/edit dialog is showing. */
export function useEditDialog<T>() {
  // `version` changes on every open; use it as the dialog's key so the form remounts empty/fresh.
  const [state, setState] = useState<{ open: boolean; editing: T | null; version: number }>({
    open: false,
    editing: null,
    version: 0,
  });
  return {
    open: state.open,
    editing: state.editing,
    version: state.version,
    openCreate: () => setState((s) => ({ open: true, editing: null, version: s.version + 1 })),
    openEdit: (row: T) => setState((s) => ({ open: true, editing: row, version: s.version + 1 })),
    setOpen: (open: boolean) => setState((s) => ({ ...s, open })),
  };
}

export function notifyError(error: unknown) {
  toast.error(error instanceof Error ? error.message : "Something went wrong.");
}
