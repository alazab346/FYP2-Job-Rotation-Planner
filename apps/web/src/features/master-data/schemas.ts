// Client-side form validation (React Hook Form + Zod). The API repeats the
// same checks on the server (ENGINEERING_RULES.md §7); these are for fast feedback.
import { z } from "zod";

const name = (label: string) =>
  z.string().trim().min(1, `Enter a ${label} name.`).max(100, "Use 100 characters or fewer.");

export const departmentSchema = z.object({
  name: name("department"),
});

export const employeeSchema = z.object({
  name: name("employee"),
  departmentId: z.number({ error: "Select a department." }).int(),
});

/**
 * Criticality scale and minimum-operator values are placeholders pending
 * HICOM confirmation (docs/decisions.md O-02).
 */
export const CRITICALITY_MIN = 1;
export const CRITICALITY_MAX = 5;

export const processSchema = z.object({
  name: name("process"),
  departmentId: z.number({ error: "Select a department." }).int(),
  minQualifiedOperators: z
    .number({ error: "Enter a whole number." })
    .int("Enter a whole number.")
    .min(1, "At least 1 qualified operator.")
    .max(50, "50 or fewer."),
  criticalityRating: z
    .number({ error: "Enter a rating." })
    .int("Enter a whole number.")
    .min(CRITICALITY_MIN, `Between ${CRITICALITY_MIN} and ${CRITICALITY_MAX}.`)
    .max(CRITICALITY_MAX, `Between ${CRITICALITY_MIN} and ${CRITICALITY_MAX}.`),
});

export const workstationSchema = z.object({
  name: name("workstation"),
  processId: z.number({ error: "Select a process." }).int(),
});

export type DepartmentValues = z.infer<typeof departmentSchema>;
export type EmployeeValues = z.infer<typeof employeeSchema>;
export type ProcessValues = z.infer<typeof processSchema>;
export type WorkstationValues = z.infer<typeof workstationSchema>;
