# Job Rotation & Multi-Skill Development Planner

**Final Year Project (FYP1 & FYP2) | Group 12 — CCC3013**

**Industry Case Study: HICOM Engineering Sdn. Bhd.**

A web-based decision-support system designed to support employee competency management, multi-skill development, and structured job rotation planning in a manufacturing environment.

The system transforms employee competency data into prioritized, constraint-validated monthly training and job-rotation recommendations. It enables supervisors to identify skill gaps, assess operational coverage, review development priorities, manage rotation plans, monitor execution, and evaluate employee competency progress.

> **Academic Project Notice:** This system was developed as a university Final Year Project. All workforce records used for development and evaluation are synthetic and do not represent actual HICOM Engineering employees or confidential organizational information.

---

## 1. Project Objectives

The project is guided by three objectives:

1. **To centralize employee competency data using a five-level skill matrix.**
2. **To prioritize employee development needs using skill gaps, backup risk, process criticality, and operational need.**
3. **To implement a web-based planner that generates monthly training and job-rotation recommendations.**

---

## 2. Problem Statement

Manufacturing organizations require employees with appropriate competencies to support operational continuity and workforce flexibility.

However, maintaining employee skill information alone is insufficient for identifying which competency gaps should be addressed first.

Without an integrated planning mechanism, organizations may face difficulties in identifying insufficient backup coverage, prioritizing employee development, and selecting feasible training or job-rotation opportunities.

This project addresses these challenges through a centralized, web-based decision-support system that integrates competency management, development prioritization, operational constraints, and monthly rotation planning.

---

## 3. Completed System Features

### 3.1 Competency Management

- Centralized employee competency records.
- Five-level competency matrix (0–4).
- Current and target competency levels.
- Employee–process competency assessments.
- Skill-gap identification.
- Assessment history and competency progression.

### 3.2 Development Prioritization

- Skill-gap analysis.
- Process backup-risk analysis.
- Process criticality.
- Operational needs.
- Weighted priority scoring.
- Transparent recommendation explanations.

### 3.3 Monthly Job Rotation Planning

- Monthly training and rotation recommendations.
- Employee eligibility verification.
- Operational constraint validation.
- Ranked development recommendations.
- Supervisor approval, modification, and rejection.
- Plan finalization and historical records.

### 3.4 Execution and Reassessment

- Training and job-rotation execution tracking.
- Completion and cancellation records.
- Execution evidence and history.
- Supervisor reassessment.
- Competency updates following reassessment.

### 3.5 Analytics and Reporting

- Interactive dashboard.
- Competency heatmap.
- Skill-gap visualization.
- Backup-risk indicators.
- Workforce development progress.
- Planning and execution reports.
- Printable reports.

### 3.6 User Management and Security

Three system roles are supported:

| Role | Main Responsibilities |
|---|---|
| Administrator | User accounts, role permissions, system configuration, and privacy-request management |
| Supervisor | Competency assessments, development planning, recommendations, execution, and reporting |
| Employee | Personal competency information, development progress, and permitted self-service functions |

Additional security features include:

- Role-based access control (RBAC).
- Protected API endpoints.
- Secure authentication and session management.
- Login lockout protection.
- Email-based password recovery.
- Account and data-access restrictions.

### 3.7 Privacy and Accessibility

- Privacy Policy, Terms of Service, and Cookie Policy pages.
- Cookie-consent management.
- Personal data access, export, and deletion request workflow.
- Administrator review of privacy requests.
- Keyboard navigation improvements.
- Accessible page landmarks and headings.
- Responsive desktop and mobile layouts.

---

## 4. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 8 |
| UI and Styling | Tailwind CSS 4, shadcn/ui, Radix UI |
| Routing | React Router |
| Data Fetching | TanStack Query |
| Forms and Validation | React Hook Form, Zod |
| Data Visualization | Recharts |
| Backend | Node.js 22, Express 5, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma 6.9 |
| Authentication | JWT, HttpOnly cookies, bcrypt |
| Email | Nodemailer, SMTP |
| Planning Engine | TypeScript, rule-based priority scoring and constraint validation |
| Testing | Vitest, Supertest, Chrome DevTools Protocol |
| Development Tools | VS Code, Git, GitHub, pnpm |
| CI/CD and Deployment Tooling | GitHub Actions, Docker, Docker Compose |
| Data Preparation | Python |

---

## 5. System Architecture

The application follows a modular full-stack architecture:

**Frontend → REST API → Business Logic / Planning Engine → PostgreSQL Database**

The frontend manages user interaction and visualization. The backend handles authentication, authorization, validation, and application operations.

The planning engine evaluates employee development opportunities using competency information, priority factors, and operational constraints.

PostgreSQL stores employee information, competency assessments, planning data, execution records, configurations, and user accounts.

### Project Structure

```text
FYP2-Job-Rotation-Planner/
├── apps/
│   ├── web/                  # React frontend
│   └── api/                  # Express backend
├── packages/
│   ├── shared
