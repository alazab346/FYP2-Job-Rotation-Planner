// Building blocks shared by the four master-data tabs.
import type { ReactNode } from "react";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Ellipsis, LoaderCircle, Pencil, Plus, Power, PowerOff, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";

export function ListToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  showInactive,
  onShowInactiveChange,
  addLabel,
  onAdd,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  showInactive: boolean;
  onShowInactiveChange: (value: boolean) => void;
  addLabel: string;
  /** Leave out to hide the add button (no permission). */
  onAdd?: () => void;
}) {
  const checkboxId = `${addLabel.replace(/\W/g, "-")}-show-inactive`;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="relative min-w-52 flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="pl-8"
          aria-label={searchPlaceholder}
        />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id={checkboxId}
          checked={showInactive}
          onCheckedChange={(checked) => onShowInactiveChange(checked === true)}
        />
        <Label htmlFor={checkboxId} className="font-normal text-muted-foreground">
          Show inactive
        </Label>
      </div>
      {onAdd && (
        <Button className="ml-auto" onClick={onAdd}>
          <Plus />
          {addLabel}
        </Button>
      )}
    </div>
  );
}

export function RowActions({
  label,
  isActive,
  pending,
  onEdit,
  onToggleActive,
  hidden = false,
  extraItems = [],
}: {
  label: string;
  isActive: boolean;
  pending: boolean;
  onEdit: () => void;
  onToggleActive: () => void;
  /** True when the user may not change this record (no permission). */
  hidden?: boolean;
  /** More menu entries shown before Deactivate, e.g. "Reset password". */
  extraItems?: { label: string; icon: ReactNode; onSelect: () => void; destructive?: boolean }[];
}) {
  if (hidden) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${label}`} disabled={pending}>
          {pending ? <LoaderCircle className="animate-spin" /> : <Ellipsis />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        {extraItems.map((item) => (
          <DropdownMenuItem key={item.label} onSelect={item.onSelect} variant={item.destructive ? "destructive" : "default"}>
            {item.icon}
            {item.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={onToggleActive} variant={isActive ? "destructive" : "default"}>
          {isActive ? <PowerOff /> : <Power />}
          {isActive ? "Deactivate" : "Reactivate"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Dialog that wraps a create/edit form. Content remounts on each open, so forms start fresh. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitting,
  submitLabel,
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitting: boolean;
  submitLabel: string;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="space-y-5"
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">{children}</div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <LoaderCircle className="animate-spin" />}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A Select bound to a numeric form field (department, process, …). */
export function NumberSelect<T extends FieldValues>({
  control,
  name,
  id,
  placeholder,
  options,
  invalid,
}: {
  control: Control<T>;
  name: Path<T>;
  id: string;
  placeholder: string;
  options: { value: number; label: string }[];
  invalid: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Select
          value={field.value === undefined ? "" : String(field.value)}
          onValueChange={(value) => field.onChange(Number(value))}
        >
          <SelectTrigger id={id} className="w-full" aria-invalid={invalid} onBlur={field.onBlur}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={String(option.value)}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}

export function LoadingRows({ columns }: { columns: number }) {
  return Array.from({ length: 3 }, (_, row) => (
    <TableRow key={row}>
      {Array.from({ length: columns }, (_, col) => (
        <TableCell key={col}>
          <Skeleton className="h-4 w-full max-w-32" />
        </TableCell>
      ))}
    </TableRow>
  ));
}

export function EmptyRow({ columns, message }: { columns: number; message: string }) {
  return (
    <TableRow>
      <TableCell colSpan={columns} className="py-10 text-center text-muted-foreground">
        {message}
      </TableCell>
    </TableRow>
  );
}

/** "#" column: position in the current (sorted/filtered) view, not an ID. */
export function RowNumberHead() {
  return (
    <TableHead className="w-12 text-center text-muted-foreground" title="Row number in the current view">
      #
    </TableHead>
  );
}

export function RowNumberCell({ index }: { index: number }) {
  return <TableCell className="w-12 text-center text-xs text-muted-foreground tabular-nums">{index + 1}</TableCell>;
}
