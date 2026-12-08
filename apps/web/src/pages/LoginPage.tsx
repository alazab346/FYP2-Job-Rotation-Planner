import { useEffect, useRef, useState, type MouseEvent } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/lib/motion";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { LoaderCircle, LogIn, TimerReset } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { AuthHeading, AuthLink } from "@/components/auth-ui";
import { homePathFor, useAuth } from "@/auth/auth-context";
import { authMode, showDemoAccounts } from "@/api/auth";
import { useAuthOptions } from "@/api/queries";
import { DEMO_PASSWORD } from "@/api/mock/data";
import { PasswordInput } from "@/components/PasswordInput";
import { ApiError } from "@/api/http";
import { useLoginCooldown } from "@/hooks/useLoginCooldown";
import { formatCountdown } from "@/lib/login-cooldown";
import { loginIdProblem, normaliseLoginId, startRecovery } from "@/lib/password-recovery";
import { clearLoginIdChange, peekLoginIdChange } from "@/lib/login-notice";

const loginSchema = z.object({
  loginIdentifier: z.string().trim().min(1, "Enter your login ID."),
  password: z.string().min(1, "Enter your password."),
});
type LoginValues = z.infer<typeof loginSchema>;

// Offline mock build only (VITE_AUTH_MODE=mock): the in-browser demo accounts. When signing in through the API there are
// no shortcuts: real Login IDs can be renamed by an Administrator, and this page must not advertise real accounts.
const demoAccounts = [
  { loginIdentifier: "admin", role: "Administrator" },
  { loginIdentifier: "supervisor", role: "Supervisor" },
  { loginIdentifier: "employee", role: "Employee" },
];

export function LoginPage() {
  const { user, login } = useAuth();
  const authOptions = useAuthOptions();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const navState = location.state as { loginIdentifier?: string; passwordReset?: boolean; from?: string } | null;
  // After an Administrator renamed their own Login ID (their session ended): announce the new one, once.
  const [renamedTo] = useState(() => peekLoginIdChange());
  useEffect(() => clearLoginIdChange(), []);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      // Pre-filled after self-registration (RegisterPage passes it in navigation state).
      loginIdentifier: navState?.loginIdentifier ?? renamedTo ?? "",
      password: "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  // The countdown shown is the one for the login ID currently typed: each login ID is locked separately by the server.
  const typedLoginId = useWatch({ control: form.control, name: "loginIdentifier" }) ?? "";
  const cooldown = useLoginCooldown(typedLoginId);

  const rootRef = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap
          .timeline({ defaults: { ease: "power2.out", clearProps: "transform,opacity,visibility" } })
          .from("[data-intro=brand] > *", { autoAlpha: 0, y: 16, duration: 0.6, stagger: 0.08 })
          .from("[data-intro=card]", { autoAlpha: 0, y: 20, duration: 0.55 }, 0.15);
      });
    },
    { scope: rootRef },
  );

  if (user) return <Navigate to={homePathFor(user)} replace />;

  async function onSubmit(values: LoginValues) {
    if (cooldown.active) return; // Enter in a field submits the form even though the button is disabled
    setError(null);
    try {
      const sessionUser = await login(values.loginIdentifier, values.password);
      cooldown.clear(values.loginIdentifier);
      navigate(navState?.from ?? homePathFor(sessionUser), { replace: true });
    } catch (e) {
      // The server decides how long to wait; the countdown only mirrors it, for the login ID that was submitted.
      if (e instanceof ApiError && e.status === 429 && cooldown.start(values.loginIdentifier, e.retryAfterSeconds)) {
        form.resetField("password");
      } else {
        setError(e instanceof Error ? e.message : "Sign-in failed.");
      }
    }
  }

  /**
   * One sign-in page serves every role, so recovery needs to know which account is meant: the Login ID must be typed
   * first. No password and no failed sign-in are needed, and the password typed (if any) is never carried over. The
   * Login ID only names the account; the recovery screen still asks for that account's registered email, and the server
   * checks both.
   */
  function onForgotPassword(e: MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    const typed = form.getValues("loginIdentifier") ?? "";
    const problem = loginIdProblem(typed);
    if (problem) {
      form.setError("loginIdentifier", { type: "manual", message: problem }, { shouldFocus: true });
      return;
    }
    startRecovery(typed);
    navigate("/forgot-password", { state: { loginIdentifier: normaliseLoginId(typed) } });
  }

  function fillDemo(loginIdentifier: string) {
    form.setValue("loginIdentifier", loginIdentifier, { shouldValidate: true });
    if (authMode === "mock" && DEMO_PASSWORD) form.setValue("password", DEMO_PASSWORD, { shouldValidate: true });
    else form.setFocus("password");
  }

  return (
    <div ref={rootRef} className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <BrandLockup />
        <div data-intro="brand" className="max-w-md">
          <p className="mb-3 text-xs font-bold tracking-[0.14em] text-sidebar-primary">WORKFORCE INTELLIGENCE</p>
          <p className="font-heading text-4xl leading-tight font-extrabold tracking-normal text-balance text-white">
            Job Rotation &amp; Multi-Skill Development Planner
          </p>
          <p className="mt-4 text-sidebar-foreground/80">
            Turn the employee × process skill matrix into ranked, constraint-checked monthly training and job-rotation
            recommendations, reviewed by supervisors.
          </p>
        </div>
        <p className="text-xs font-semibold tracking-[0.12em] text-sidebar-foreground/60">
          HICOM ENGINEERING · FYP PROJECT · ACADEMIC PILOT
        </p>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-80 rounded-full border-[40px] border-white/5" />
      </section>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div data-intro="card" className="w-full max-w-md space-y-6">
          <BrandLockup tone="dark" className="lg:hidden" />

          <Card>
            <CardHeader>
              <AuthHeading>Sign in</AuthHeading>
              <CardDescription>Use your planner account to continue.</CardDescription>
            </CardHeader>
            <CardContent>
              {navState?.passwordReset && (
                <p role="status" className="mb-4 rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm text-success">
                  Your password has been successfully reset. Please sign in using your new password.
                </p>
              )}
              {renamedTo && (
                <p role="status" className="mb-4 rounded-md border border-success/30 bg-success-soft px-3 py-2 text-sm text-success" data-testid="login-id-changed-notice">
                  Your Login ID was changed to <strong>{renamedTo}</strong>. Sign in with the new Login ID and your usual password.
                </p>
              )}
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="loginIdentifier">Login ID</Label>
                  <Input
                    id="loginIdentifier"
                    autoComplete="username"
                    aria-invalid={!!errors.loginIdentifier}
                    aria-describedby={errors.loginIdentifier ? "loginIdentifier-error" : undefined}
                    {...form.register("loginIdentifier", { onChange: () => form.clearErrors("loginIdentifier") })}
                  />
                  {errors.loginIdentifier && (
                    <p id="loginIdentifier-error" role="alert" className="text-xs text-destructive" data-testid="login-id-error">
                      {errors.loginIdentifier.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    aria-invalid={!!errors.password}
                    {...form.register("password")}
                  />
                  {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
                  {authMode === "api" && (
                    <div className="flex justify-end">
                      <AuthLink to="/forgot-password" onClick={onForgotPassword} className="-mr-1 text-xs" data-testid="forgot-password">
                        Forgot password?
                      </AuthLink>
                    </div>
                  )}
                </div>

                {cooldown.active ? (
                  <div role="alert" className="rounded-md border border-warning/40 bg-warning-soft px-3 py-3 text-warning">
                    <p className="text-sm font-semibold">Too many unsuccessful sign-in attempts.</p>
                    <p className="text-sm">Please wait before trying again.</p>
                    <p
                      role="timer"
                      aria-live="off"
                      aria-label={`${cooldown.remaining} seconds remaining`}
                      className="mt-2 flex items-center gap-2 font-mono text-3xl leading-none font-bold tabular-nums"
                    >
                      <TimerReset className="size-6 shrink-0" aria-hidden />
                      <span data-testid="login-countdown">{formatCountdown(cooldown.remaining)}</span>
                    </p>
                  </div>
                ) : cooldown.expired ? (
                  <p role="status" className="rounded-md bg-success-soft px-3 py-2 text-sm text-success">
                    You can try signing in again.
                  </p>
                ) : null}

                {error && !cooldown.active && (
                  <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                )}

                <Button type="submit" size="lg" className="h-10 w-full" disabled={isSubmitting || cooldown.active}>
                  {isSubmitting ? <LoaderCircle className="animate-spin" /> : <LogIn />}
                  {cooldown.active ? `Try again in ${cooldown.remaining}s` : "Sign in"}
                </Button>
              </form>

              {authOptions.data?.selfRegistration ? (
                <p className="mt-4 text-center text-sm text-muted-foreground">
                  Employee without an account?{" "}
                  <AuthLink to="/register">Register for self-service</AuthLink>
                </p>
              ) : (
                <p className="mt-4 text-center text-sm text-muted-foreground">No account yet? Ask your administrator to create one.</p>
              )}
            </CardContent>
          </Card>

          {showDemoAccounts && (
          <div className="rounded-lg border border-dashed bg-card/60 p-4 text-sm">
            <p className="font-semibold">Demo accounts (synthetic)</p>
            <p className="mb-3 text-xs text-muted-foreground">
              Mock sign-in (VITE_AUTH_MODE=mock). Password for all: <code className="font-semibold">{DEMO_PASSWORD}</code>
            </p>
            <div className="flex flex-wrap gap-2">
              {demoAccounts.map((account) => (
                <Button
                  key={account.loginIdentifier}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fillDemo(account.loginIdentifier)}
                >
                  {account.role}
                </Button>
              ))}
            </div>
          </div>
          )}

          <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <Link to="/privacy" className="transition-colors hover:text-foreground">Privacy Policy</Link>
            <Link to="/terms" className="transition-colors hover:text-foreground">Terms of Service</Link>
            <Link to="/cookies" className="transition-colors hover:text-foreground">Cookie Policy</Link>
          </nav>
        </div>
      </main>
    </div>
  );
}
