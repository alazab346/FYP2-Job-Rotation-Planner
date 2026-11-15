// My account (D-35): own profile and own password, through the real API.
// Not available in mock mode (VITE_AUTH_MODE=mock).
import type { AppUser, SessionUser } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";

export interface ProfileUpdate {
  fullName: string | null;
  email: string | null;
  phone: string | null;
}

const mockOnly = () => Promise.reject(new Error("Not available in mock mode. Use the real API (remove VITE_AUTH_MODE=mock)."));
const real = authMode === "api";

export const getAccount = () => (real ? apiRequest<AppUser>("/account") : mockOnly());
export const updateAccount = (input: ProfileUpdate) =>
  real ? apiRequest<AppUser>("/account", { method: "PATCH", body: input }) : mockOnly();
export const changePassword = (currentPassword: string, newPassword: string) =>
  real
    ? apiRequest<SessionUser>("/account/password", { method: "POST", body: { currentPassword, newPassword } })
    : mockOnly();
