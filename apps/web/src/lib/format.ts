/** "Ahmad Faiz" -> "AF" */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/** Employee number shown to users, e.g. 2 -> "E-0002". */
export function employeeCode(employeeId: number): string {
  return `E-${String(employeeId).padStart(4, "0")}`;
}

/** "E-0002" / "e2" / "2" -> 2, or null if it isn't a valid code. */
export function parseEmployeeCode(code: string): number | null {
  const match = code.trim().match(/^(?:e-?)?0*(\d+)$/i);
  return match ? Number(match[1]) : null;
}
