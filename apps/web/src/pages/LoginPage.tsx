import { useRef, useState } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/lib/motion";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { LoaderCircle, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandLockup } from "@/components/layout/BrandLockup";
import { homePathFor, useAuth } from "@/auth/auth-context";
import { authMode, showDemoAccounts } from "@/api/auth";
import { useAuthOptions } from "@/api/queries";
import { DEMO_PASSWORD } from "@/api/mock/data";
import { PasswordInput } from "@/components/PasswordInput";

const loginSchema = z.object({
  loginIdentifier: z.string().trim().min(1, "Enter your login ID."),
  password: z.string().min(1, "Enter your password."),
});
type LoginValues = z.infer<typeof loginSchema>;

// Synthetic test accounts. Real API: seeded by prisma/seed.ts, password = SEED_PASSWORD
// from your .env. Mock mode: the in-browser demo accounts (password only present in mock-mode builds).
const demoAccounts =
  authMode === "api"
    ? [
        { loginIdentifier: "test-administrator", role: "Administrator" },
        { loginIdentifier: "test-supervisor", role: "Supervisor" },
        { loginIdentifier: "test-employee", role: "Employee" }, // added by `pnpm db:seed:dev`
      ]
    : [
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

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      // Pre-filled after self-registration (RegisterPage passes it in navigation state).
      loginIdentifier: (location.state as { loginIdentifier?: string } | null)?.loginIdentifier ?? "",
      password: "",
    },
  });
  const { errors, isSubmitting } = form.formState;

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
    setError(null);
    try {
      const sessionUser = await login(values.loginIdentifier, values.password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? homePathFor(sessionUser), { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    }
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
          <h1 className="text-4xl leading-tight font-extrabold text-white">
            Job Rotation &amp; Multi-Skill Development Planner
          </h1>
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

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div data-intro="card" className="w-full max-w-md space-y-6">
          <BrandLockup tone="dark" className="lg:hidden" />

          <Card>
            <CardHeader>
              <CardTitle className="text-xl font-bold">Sign in</CardTitle>
              <CardDescription>Use your planner account to continue.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="loginIdentifier">Login ID</Label>
                  <Input
                    id="loginIdentifier"
                    autoComplete="username"
                    aria-invalid={!!errors.loginIdentifier}
                    {...form.register("loginIdentifier")}
                  />
                  {errors.loginIdentifier && <p className="text-xs text-destructive">{errors.loginIdentifier.message}</p>}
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
                      <Link to="/forgot-password" className="text-xs font-medium text-accent-foreground underline-offset-4 hover:underline">
                        Forgot password?
                      </Link>
                    </div>
                  )}
                </div>

                {error && (
                  <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
                    {error}
                  </p>
                )}

                <Button type="submit" size="lg" className="h-10 w-full" disabled={isSubmitting}>
                  {isSubmitting ? <LoaderCircle className="animate-spin" /> : <LogIn />}
                  Sign in
                </Button>
              </form>

              {authOptions.data?.selfRegistration ? (
                <p className="mt-4 text-center text-sm text-muted-foreground">
                  Employee without an account?{" "}
                  <Link to="/register" className="font-medium text-accent-foreground underline-offset-4 hover:underline">
                    Register for self-service
                  </Link>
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
              {authMode === "api" ? (
                <>
                  Signs in through the API. Password: the <code className="font-semibold">SEED_PASSWORD</code> in your .env
                </>
              ) : (
                <>
                  Mock sign-in (VITE_AUTH_MODE=mock). Password for all: <code className="font-semibold">{DEMO_PASSWORD}</code>
                </>
              )}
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
        </div>
      </section>
    </div>
  );
}
