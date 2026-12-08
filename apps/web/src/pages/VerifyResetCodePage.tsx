import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Info, LoaderCircle, RotateCw, ShieldCheck, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { AuthBackLink, AuthHeading, AuthLink } from "@/components/auth-ui";
import { ApiError } from "@/api/http";
import { requestPasswordReset, verifyResetCode } from "@/api/password-reset";
import { useNow } from "@/hooks/useNow";

const NEUTRAL_NOTICE = "If these details match a registered account, a verification code will be sent to the registered email address.";
import {
  codeInput,
  formatMinutesSeconds,
  isCompleteCode,
  loadRecovery,
  recoveryAfterRequest,
  hasRequestedCode,
  rememberResetGrant,
  saveRecovery,
  secondsUntil,
  type RecoveryState,
} from "@/lib/password-recovery";

/**
 * D-37 (revised), step 2 of 3: enter the six-digit code from the email. The server checks it (for the Login ID and
 * email entered on step 1) and, when it is right, uses it up and returns a one-time reset authorization that is kept in
 * memory only. This screen mirrors the 5-minute validity and the 60-second resend wait. It is shown the same way
 * whether or not the Login ID and email matched an account (no enumeration), and it survives a reload (the Login ID,
 * email and deadlines are in sessionStorage; the code is never stored).
 */
export function VerifyResetCodePage() {
  const [recovery, setRecovery] = useState<RecoveryState | null>(() => loadRecovery());
  if (!hasRequestedCode(recovery)) return <Navigate to="/forgot-password" replace />;
  return <VerifyForm recovery={recovery} onResent={setRecovery} />;
}

function VerifyForm({ recovery, onResent }: { recovery: RecoveryState; onResent: (r: RecoveryState) => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const now = useNow();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const navState = location.state as { sentMessage?: string; notice?: string } | null;
  // The neutral statement about what happens next (the API's own wording). It is the same for every request, so it never
  // says that an email WAS sent; after a resend it also says that earlier codes stop working.
  const [notice, setNotice] = useState<string | null>(navState?.sentMessage ?? NEUTRAL_NOTICE);
  const [locked, setLocked] = useState(false); // too many incorrect codes: only a new code helps
  const [busy, setBusy] = useState<"verify" | "resend" | null>(null);

  const validFor = secondsUntil(recovery.expiresAt, now);
  const resendIn = secondsUntil(recovery.resendAt, now);
  const used = !!recovery.codeUsed; // verified earlier (e.g. the new-password screen was reloaded): request a new one
  const expired = validFor === 0;
  const canVerify = isCompleteCode(code) && !expired && !used && !locked && busy === null;

  async function onVerify(e: FormEvent) {
    e.preventDefault();
    if (!canVerify) return;
    setBusy("verify");
    setError(null);
    try {
      const { resetToken, expiresInSeconds } = await verifyResetCode(recovery.loginIdentifier, recovery.email, code);
      rememberResetGrant(recovery.loginIdentifier, resetToken, expiresInSeconds); // memory only, never stored
      saveRecovery({ ...recovery, codeUsed: true });
      setCode("");
      navigate("/forgot-password/reset");
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && /incorrect codes/i.test(err.message)) setLocked(true);
      setError(err instanceof Error ? err.message : "The code could not be checked. Please try again.");
      setCode("");
    } finally {
      setBusy(null);
    }
  }

  async function onResend() {
    if (resendIn > 0 || busy) return;
    setBusy("resend");
    setError(null);
    try {
      const answer = await requestPasswordReset(recovery.loginIdentifier, recovery.email);
      const next = recoveryAfterRequest(recovery.loginIdentifier, recovery.email, answer.expiresInSeconds, answer.resendAfterSeconds);
      saveRecovery(next);
      onResent(next);
      setLocked(false);
      setCode("");
      setNotice(`${answer.message} Any earlier code no longer works.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "A new code could not be requested. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="grid min-h-svh place-items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <BrandLockup tone="dark" />
        <Card>
          <CardHeader>
            <AuthHeading className="flex items-center gap-2">
              <ShieldCheck className="size-5" aria-hidden />
              Enter your verification code
            </AuthHeading>
            <CardDescription>Enter the six-digit verification code you receive by email.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {navState?.notice && (
              <p role="alert" className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning" data-testid="otp-notice">
                {navState.notice}
              </p>
            )}
            {/* Neutral, not a success message: the same text is shown whether or not the details matched an account,
                so it never claims that an email was sent (that would reveal which accounts exist). */}
            {notice && (
              <div role="status" className="flex gap-3 rounded-lg border bg-muted/50 p-3 text-sm" data-testid="otp-neutral-notice">
                <Info className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                <p>{notice}</p>
              </div>
            )}

            <p className="text-sm text-muted-foreground">
              Details entered: Login ID <span className="font-medium break-all text-foreground" data-testid="otp-login-id">{recovery.loginIdentifier}</span>,
              email <span className="font-medium break-all text-foreground">{recovery.email}</span>.{" "}
              <AuthLink to="/forgot-password">Change details</AuthLink>
            </p>

            <form onSubmit={onVerify} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="otp">Verification code</Label>
                <Input
                  id="otp"
                  name="otp"
                  value={code}
                  onChange={(e) => setCode(codeInput(e.target.value))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  // No maxLength: it would cut a pasted "123 456" to "123 45" before the digits are extracted.
                  // codeInput() keeps at most six digits.
                  autoFocus
                  placeholder="••••••"
                  aria-describedby="otp-validity"
                  aria-invalid={!!error}
                  className="h-12 text-center font-mono text-2xl font-bold tracking-[0.5em] tabular-nums"
                  data-testid="otp-input"
                />
              </div>

              {used ? (
                <p id="otp-validity" role="alert" className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning">
                  This code has already been used. Request a new code.
                </p>
              ) : expired ? (
                <p id="otp-validity" role="alert" className="rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning">
                  The 5-minute window has ended. If you did not receive a code, or it no longer works, request a new one.
                </p>
              ) : (
                <p id="otp-validity" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Timer className="size-4 shrink-0" aria-hidden />
                  <span>
                    If a code was sent, it works for 5 minutes after your request. Time left:{" "}
                    <span className="font-mono font-semibold text-foreground tabular-nums" data-testid="otp-validity">
                      {formatMinutesSeconds(validFor)}
                    </span>
                  </span>
                </p>
              )}

              {error && (
                <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" data-testid="otp-error">
                  {error}
                </p>
              )}

              <Button type="submit" size="lg" className="h-10 w-full" disabled={!canVerify}>
                {busy === "verify" ? <LoaderCircle className="animate-spin" /> : <ShieldCheck />}
                Verify code
              </Button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm">
              <span className="text-muted-foreground">Didn't receive a code?</span>
              <Button type="button" variant="outline" size="sm" onClick={onResend} disabled={resendIn > 0 || busy !== null} data-testid="otp-resend">
                {busy === "resend" ? <LoaderCircle className="animate-spin" /> : <RotateCw />}
                {resendIn > 0 ? `Resend code in ${formatMinutesSeconds(resendIn)}` : "Resend code"}
              </Button>
            </div>

            <p className="text-xs text-muted-foreground" data-testid="otp-help">
              If you don't receive a code, check that you entered the Login ID and registered email associated with the same
              account (use "Change details"), and check your spam folder, or contact your administrator.
            </p>

            <AuthBackLink />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
