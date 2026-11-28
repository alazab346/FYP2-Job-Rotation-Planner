// User accounts and roles (FR-1 to FR-4) through the real API, or the
// in-browser mock when VITE_AUTH_MODE=mock.
import type { AppUser, Role } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";
import type { RegistrationInput, UserCreateInput, UserUpdateInput } from "./mock/server";

/** An updated account; the extra flags are present only when the Login ID was changed. */
export type UpdatedUser = AppUser & {
  loginIdChanged?: boolean;
  /** The caller renamed their own account: their session ended and they must sign in again. */
  sessionEnded?: boolean;
};

const real = authMode === "api";

export const getRoles = () => (real ? apiRequest<Role[]>("/roles") : mock.getRoles());
export const getUsers = () => (real ? apiRequest<AppUser[]>("/users") : mock.getUsers());

export const createUser = (input: UserCreateInput) =>
  real ? apiRequest<AppUser>("/users", { method: "POST", body: input }) : mock.createUser(input);

/** The server takes the acting user from the session; `actingUserId` is only used by the mock. */
export const updateUser = (id: number, input: UserUpdateInput, actingUserId: number): Promise<UpdatedUser> =>
  real ? apiRequest<UpdatedUser>(`/users/${id}`, { method: "PATCH", body: input }) : mock.updateUser(id, input, actingUserId);

export const setUserActive = (id: number, isActive: boolean, actingUserId: number) =>
  real
    ? apiRequest<AppUser>(`/users/${id}/status`, { method: "PATCH", body: { isActive } })
    : mock.setUserActive(id, isActive, actingUserId);

export const registerEmployee = (input: RegistrationInput) =>
  real
    ? apiRequest<{ loginIdentifier: string }>("/auth/register", { method: "POST", body: input })
    : mock.registerEmployee(input);

/** Admin sets a temporary password; the user must change it at the next sign-in (D-35). */
export const resetUserPassword = (id: number, newPassword: string) =>
  real
    ? apiRequest<AppUser>(`/users/${id}/password`, { method: "POST", body: { newPassword } })
    : Promise.reject(new Error("Not available in mock mode."));

export interface DeletionCheck {
  assessments: number;
  decisions: number;
  linkedEmployee: { employeeId: number; name: string } | null;
  canDelete: boolean;
}

/** What deleting would affect (D-36). */
export const getDeletionCheck = (id: number) =>
  real ? apiRequest<DeletionCheck>(`/users/${id}/deletion-check`) : Promise.reject(new Error("Not available in mock mode."));

/** Permanently deletes an account without recorded history (D-36). */
export const deleteUser = (id: number) =>
  real ? apiRequest<void>(`/users/${id}`, { method: "DELETE" }) : Promise.reject(new Error("Not available in mock mode."));
