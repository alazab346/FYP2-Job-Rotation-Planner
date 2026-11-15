// "Forgot password" by email (D-37), real API only.
import { authMode } from "./auth";
import { apiRequest } from "./http";

const mockOnly = () => Promise.reject(new Error("Not available in mock mode."));

export const requestPasswordReset = (email: string) =>
  authMode === "api"
    ? apiRequest<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email } })
    : mockOnly();

export const resetPassword = (token: string, newPassword: string) =>
  authMode === "api"
    ? apiRequest<{ message: string }>("/auth/reset-password", { method: "POST", body: { token, newPassword } })
    : mockOnly();
