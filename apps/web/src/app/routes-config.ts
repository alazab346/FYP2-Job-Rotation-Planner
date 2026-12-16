// Single source of truth for app pages: used by the router, the sidebar and
// the top bar. Each page lists the FYP1 requirements it implements
// (report Table 3.3) for traceability (ENGINEERING_RULES.md §5).
import type { LucideIcon } from "lucide-react";
import {
  BookOpenCheck,
  CalendarRange,
  ChartLine,
  ClipboardCheck,
  Database,
  Gauge,
  Grid3x3,
  History,
  IdCard,
  KeyRound,
  LayoutGrid,
  ListChecks,
  ShieldCheck,
  ShieldEllipsis,
  SlidersHorizontal,
  Target,
  UserRound,
  Users,
} from "lucide-react";
import type { PermissionKey, SessionUser } from "@job-planner/shared";

export interface AppPage {
  path: string;
  title: string;
  description: string;
  requirements: string[];
  /** Permission needed to open the page (D-34). The API checks it again on every request. */
  permission: PermissionKey;
  icon: LucideIcon;
  /** Pages with a finished implementation; the rest show a placeholder. */
  implemented?: boolean;
}

export const appPages: AppPage[] = [
  // Administrator + Supervisor
  {
    path: "/",
    title: "Overview",
    description: "Competency readiness, development needs and workforce coverage at a glance.",
    requirements: [],
    permission: "dashboard.view",
    icon: LayoutGrid,
    implemented: true,
  },

  // Administrator
  {
    path: "/admin/users",
    title: "User accounts",
    description: "Create, update and deactivate user accounts and assign roles.",
    requirements: ["FR-1", "FR-2", "FR-3"],
    permission: "users.view",
    icon: Users,
    implemented: true,
  },
  {
    path: "/admin/roles",
    title: "Roles & permissions",
    description: "Choose what each role is allowed to see and do. The server enforces every permission.",
    requirements: ["FR-2"],
    permission: "roles.manage",
    icon: KeyRound,
    implemented: true,
  },
  {
    path: "/admin/master-data",
    title: "Master data",
    description: "Departments, employees, processes and workstations, including minimum qualified operators and process criticality.",
    requirements: ["FR-5", "FR-6", "FR-7", "FR-8", "FR-9", "FR-10"],
    permission: "master_data.view",
    icon: Database,
    implemented: true,
  },
  {
    path: "/admin/operational-need",
    title: "Operational need",
    description: "Record the operational need of each process for a planning period.",
    requirements: ["FR-26"],
    permission: "settings.view",
    icon: Gauge,
    implemented: true,
  },
  {
    path: "/admin/scoring",
    title: "Scoring configuration",
    description: "Factor weights and normalisation method used in priority scoring.",
    requirements: ["FR-27", "FR-28"],
    permission: "settings.view",
    icon: SlidersHorizontal,
    implemented: true,
  },
  {
    path: "/admin/constraints",
    title: "Constraint rules",
    description: "Hard-constraint rules and the feasibility data (availability, eligibility) needed to evaluate them.",
    requirements: ["FR-30"],
    permission: "settings.view",
    icon: ShieldCheck,
    implemented: true,
  },
  {
    path: "/admin/privacy-requests",
    title: "Privacy requests",
    description: "Review and process data-deletion, export, and access requests.",
    requirements: [],
    permission: "privacy.manage",
    icon: ShieldEllipsis,
    implemented: true,
  },

  // Supervisor
  {
    path: "/competency",
    title: "Competency matrix",
    description: "Current and target levels for every employee–process pair, shown as a skill heatmap.",
    requirements: ["FR-18", "FR-19", "FR-20", "FR-41"],
    permission: "competency.view",
    icon: Grid3x3,
    implemented: true,
  },
  {
    path: "/assessments",
    title: "Assessments",
    description: "Record competency assessments; the current level changes only through an assessment.",
    requirements: ["FR-21", "FR-22"],
    permission: "competency.view",
    icon: ClipboardCheck,
    implemented: true,
  },
  {
    path: "/gaps",
    title: "Gaps & backup risk",
    description: "Skill gaps per employee and qualified-operator coverage per process.",
    requirements: ["FR-23", "FR-24", "FR-25", "FR-42", "FR-43"],
    permission: "gaps.view",
    icon: Target,
    implemented: true,
  },
  {
    path: "/planning",
    title: "Monthly planning",
    description: "Ranked, constraint-checked training and job-rotation recommendations to approve, modify or reject.",
    requirements: ["FR-29", "FR-31", "FR-32", "FR-33", "FR-34", "FR-35", "FR-36", "FR-37", "FR-38", "FR-44"],
    permission: "planning.view",
    icon: CalendarRange,
    implemented: true,
  },
  {
    path: "/execution",
    title: "Execution & reassessment",
    description: "Record execution status and reassess competency after approved actions.",
    requirements: ["FR-39", "FR-40"],
    permission: "execution.manage",
    icon: ListChecks,
    implemented: true,
  },

  // Administrator + Supervisor
  {
    path: "/reports",
    title: "Progress & reports",
    description: "Skill heatmap, training-gap, backup-risk, monthly recommendation and progress reports.",
    requirements: ["FR-41", "FR-42", "FR-43", "FR-44", "FR-45"],
    permission: "reports.view",
    icon: ChartLine,
    implemented: true,
  },

  // Employee self-service (own records only, FR-17)
  {
    path: "/me",
    title: "My overview",
    description: "Your competency levels, development needs and assigned actions.",
    requirements: ["FR-12", "FR-17"],
    permission: "self.view",
    icon: LayoutGrid,
    implemented: true,
  },
  {
    path: "/me/profile",
    title: "My profile",
    description: "View and maintain your permitted profile information.",
    requirements: ["FR-11", "FR-12"],
    permission: "self.view",
    icon: IdCard,
    implemented: true,
  },
  {
    path: "/me/competencies",
    title: "My competencies",
    description: "Your current and target levels and skill gaps for each process.",
    requirements: ["FR-13", "FR-14"],
    permission: "self.view",
    icon: UserRound,
    implemented: true,
  },
  {
    path: "/me/actions",
    title: "My development actions",
    description: "Training and job-rotation actions assigned to you once approved.",
    requirements: ["FR-15"],
    permission: "self.view",
    icon: BookOpenCheck,
    implemented: true,
  },
  {
    path: "/me/progress",
    title: "My progress",
    description: "Your progress and competency assessment history.",
    requirements: ["FR-16"],
    permission: "self.view",
    icon: History,
    implemented: true,
  },
];

/** Pages the user may open, in menu order. */
export function pagesFor(user: SessionUser): AppPage[] {
  return appPages.filter((page) => user.permissions.includes(page.permission));
}

/** First page the user may open ("/" for dashboards, "/me" for self-service), or /no-access. */
export function firstAllowedPath(user: SessionUser): string {
  return pagesFor(user)[0]?.path ?? "/no-access";
}

export function findPage(pathname: string): AppPage | undefined {
  return appPages.find((page) => page.path === pathname);
}
