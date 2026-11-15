// Client-side validation for accounts and registration. The API repeats
// these checks; these give fast feedback in the form.
import { z } from "zod";
import { parseEmployeeCode } from "@/lib/format";

/** Fixed role ids from the seed (roles table: 1 Administrator, 2 Supervisor, 3 Employee). */
export const EMPLOYEE_ROLE_ID = 3;

export const loginIdentifierField = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,30}$/, "3–30 characters: letters, numbers, dot, dash or underscore.");

export const passwordField = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/\d/, "Include at least one number.");

const employeeLink = z.number().int().nullable();

/** Optional profile fields (D-35); empty means "not set". */
export const profileSchema = z.object({
  fullName: z.string().trim().max(100, "Use 100 characters or fewer."),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("Enter a valid email address.").max(255)]),
  phone: z.union([z.literal(""), z.string().trim().regex(/^[+0-9 ()-]{6,30}$/, "Enter a valid phone number.")]),
});
export type ProfileValues = z.infer<typeof profileSchema>;
export const emptyProfile: ProfileValues = { fullName: "", email: "", phone: "" };
/** Form values -> API body ("" becomes null). */
export const profileBody = (v: ProfileValues) => ({
  fullName: v.fullName.trim() || null,
  email: v.email.trim() || null,
  phone: v.phone.trim() || null,
});

/** New password + confirmation, shared by every password form. */
export const newPasswordSchema = z
  .object({ newPassword: passwordField, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] });
export type NewPasswordValues = z.infer<typeof newPasswordSchema>;

export const userCreateSchema = z
  .object({
    ...profileSchema.shape,
    loginIdentifier: loginIdentifierField,
    roleId: z.number({ error: "Select a role." }).int(),
    employeeId: employeeLink,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] })
  .refine((v) => v.roleId !== EMPLOYEE_ROLE_ID || v.employeeId !== null, {
    message: "Employee accounts must be linked to an employee record.",
    path: ["employeeId"],
  });

export const userUpdateSchema = z
  .object({
    ...profileSchema.shape,
    roleId: z.number({ error: "Select a role." }).int(),
    employeeId: employeeLink,
  })
  .refine((v) => v.roleId !== EMPLOYEE_ROLE_ID || v.employeeId !== null, {
    message: "Employee accounts must be linked to an employee record.",
    path: ["employeeId"],
  });

export const registrationSchema = z
  .object({
    employeeCode: z
      .string()
      .trim()
      .min(1, "Enter your employee number.")
      .refine((code) => parseEmployeeCode(code) !== null, "Use the format E-0001."),
    fullName: z.string().trim().min(1, "Enter your full name as on your employee record."),
    loginIdentifier: loginIdentifierField,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] });

export type UserCreateValues = z.infer<typeof userCreateSchema>;
export type UserUpdateValues = z.infer<typeof userUpdateSchema>;
export type RegistrationValues = z.infer<typeof registrationSchema>;
