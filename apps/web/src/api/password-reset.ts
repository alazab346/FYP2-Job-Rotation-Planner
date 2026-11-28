// "Forgot password" with a six-digit code sent to the account's registered email (D-37, revised), real API only.
import { authMode } from "./auth";
import { apiRequest } from "./http";

const mockOnly = () => Promise.reject(new Error("Password recovery by email needs the real API (it is not available in mock mode)."));

export interface CodeRequested {
  message: string;
  /** How long a code is valid (300). */
  expiresInSeconds: number;
  /** How long before another code may be requested (60). */
  resendAfterSeconds: number;
}

/** Asks for a code for this Login ID. The answer is the same whether or not the Login ID and email match an account. */
export const requestPasswordReset = (loginIdentifier: string, email: string) =>
  authMode === "api"
    ? apiRequest<CodeRequested>("/auth/forgot-password", { method: "POST", body: { loginIdentifier, email } })
    : mockOnly();

/** Checks the code (the server uses it up) and returns a one-time reset authorization for that account. */
export const verifyResetCode = (loginIdentifier: string, email: string, code: string) =>
  authMode === "api"
    ? apiRequest<{ verified: true; resetToken: string; expiresInSeconds: number }>("/auth/verify-otp", {
        method: "POST",
        body: { loginIdentifier, email, code },
      })
    : mockOnly();

/** Sets the new password with the reset authorization; every session of that account ends. No sign-in happens here. */
export const resetPasswordWithToken = (resetToken: string, newPassword: string) =>
  authMode === "api"
    ? apiRequest<{ message: string }>("/auth/reset-password", { method: "POST", body: { resetToken, newPassword } })
    : mockOnly();
