import type { ReactNode } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import { RequireAuth } from "@/auth/RequireAuth";
import { AppLayout } from "@/components/layout/AppLayout";
import { MasterDataPage } from "@/features/master-data/MasterDataPage";
import { UsersPage } from "@/features/users/UsersPage";
import { RolesPage } from "@/features/roles/RolesPage";
import { NoAccessPage } from "@/pages/NoAccessPage";
import { ChangePasswordPage } from "@/pages/ChangePasswordPage";
import { MyAccountPage } from "@/features/account/MyAccountPage";
import { ConstraintsPage } from "@/features/admin-settings/ConstraintsPage";
import { OperationalNeedPage } from "@/features/admin-settings/OperationalNeedPage";
import { ScoringPage } from "@/features/admin-settings/ScoringPage";
import { AssessmentsPage } from "@/features/competency/AssessmentsPage";
import { CompetencyMatrixPage } from "@/features/competency/CompetencyMatrixPage";
import { GapsPage } from "@/features/gaps/GapsPage";
import { PlanningPage } from "@/features/planning/PlanningPage";
import { ExecutionPage } from "@/features/execution/ExecutionPage";
import { ReportsPage } from "@/features/reports/ReportsPage";
import { PrintReportPage } from "@/features/reports/print/PrintReportPage";
import { MyActionsPage } from "@/features/me/MyActionsPage";
import { MyCompetenciesPage } from "@/features/me/MyCompetenciesPage";
import { MyOverviewPage } from "@/features/me/MyOverviewPage";
import { MyProfilePage } from "@/features/me/MyProfilePage";
import { MyProgressPage } from "@/features/me/MyProgressPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { LoginPage } from "@/pages/LoginPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PlaceholderPage } from "@/pages/PlaceholderPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage";
import { ResetPasswordPage } from "@/pages/ResetPasswordPage";
import { VerifyResetCodePage } from "@/pages/VerifyResetCodePage";
import { PrivacyPolicyPage } from "@/pages/legal/PrivacyPolicyPage";
import { TermsOfServicePage } from "@/pages/legal/TermsOfServicePage";
import { CookiePolicyPage } from "@/pages/legal/CookiePolicyPage";
import { PrivacyRequestsPage } from "@/features/admin-settings/PrivacyRequestsPage";
import { appPages, type AppPage } from "./routes-config";

/** Finished pages, keyed by path. Anything missing renders a placeholder. */
const implementedPages: Record<string, ReactNode> = {
  "/": <DashboardPage />,
  "/admin/master-data": <MasterDataPage />,
  "/admin/users": <UsersPage />,
  "/admin/roles": <RolesPage />,
  "/admin/operational-need": <OperationalNeedPage />,
  "/admin/scoring": <ScoringPage />,
  "/admin/constraints": <ConstraintsPage />,
  "/competency": <CompetencyMatrixPage />,
  "/assessments": <AssessmentsPage />,
  "/gaps": <GapsPage />,
  "/planning": <PlanningPage />,
  "/execution": <ExecutionPage />,
  "/reports": <ReportsPage />,
  "/me": <MyOverviewPage />,
  "/me/profile": <MyProfilePage />,
  "/me/competencies": <MyCompetenciesPage />,
  "/me/actions": <MyActionsPage />,
  "/me/progress": <MyProgressPage />,
  "/admin/privacy-requests": <PrivacyRequestsPage />,
};

function toRoute(page: AppPage): RouteObject {
  return {
    // Each page is wrapped in its own permission guard (FR-2, D-34).
    element: <RequireAuth permission={page.permission} />,
    children: [
      {
        path: page.path,
        element: implementedPages[page.path] ?? <PlaceholderPage page={page} />,
      },
    ],
  };
}

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/register", element: <RegisterPage /> },
  // Legal pages (public, no authentication required)
  { path: "/privacy", element: <PrivacyPolicyPage /> },
  { path: "/terms", element: <TermsOfServicePage /> },
  { path: "/cookies", element: <CookiePolicyPage /> },
  // Password recovery with an emailed six-digit code: email -> code -> new password (D-37, revised).
  { path: "/forgot-password", element: <ForgotPasswordPage /> },
  { path: "/forgot-password/verify", element: <VerifyResetCodePage /> },
  { path: "/forgot-password/reset", element: <ResetPasswordPage /> },
  // The former emailed-link address: links are no longer issued, so send the user to the start of the code flow.
  { path: "/reset-password", element: <Navigate to="/forgot-password" replace /> },
  {
    // Printable report: its own A4 page, without the app's sidebar and top bar.
    element: <RequireAuth permission="reports.view" />,
    children: [{ path: "/reports/print", element: <PrintReportPage /> }],
  },
  {
    element: <RequireAuth />,
    children: [
      { path: "/no-access", element: <NoAccessPage /> },
      { path: "/account/password", element: <ChangePasswordPage /> },
    ],
  },
  {
    // FR-1: everything below requires a signed-in user.
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        // My account is open to every signed-in user (D-35).
        children: [...appPages.map(toRoute), { path: "/account", element: <MyAccountPage /> }],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
