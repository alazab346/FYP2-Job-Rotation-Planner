// Master data (FR-5 to FR-10): departments, employees, processes, workstations.
// Reads: departments, processes and workstations are reference data for any
// signed-in user; the full employee list needs master_data.view or
// competency.view, otherwise a user only receives their own employee record.
// Writes: master_data.manage (D-34). Records are deactivated, never deleted (D-28).
// Same rules as the web app's former mock API, now enforced on the server.
import { Router, type Request } from "express";
import { z } from "zod";
import type { Department, Employee, Process, Workstation } from "@prisma/client";
import { HttpError } from "../lib/http-error.js";
import { prisma } from "../lib/prisma.js";
import { idParam, nameField, statusSchema } from "../lib/validation.js";
import { hasPermission, requireAuth, requirePermission } from "../middleware/auth.js";

export const masterDataRouter = Router();
masterDataRouter.use(["/departments", "/employees", "/processes", "/workstations"], requireAuth);
const adminOnly = requirePermission("master_data.manage");

// Every pilot record is synthetic; the origin is not stored in the database (D-13, D-29).
const SYNTHETIC = { dataOrigin: "synthetic" as const };
const department = (d: Department) => ({ departmentId: d.departmentId, name: d.name, isActive: d.isActive, ...SYNTHETIC });
const employee = (e: Employee) => ({
  employeeId: e.employeeId,
  userId: e.userId,
  departmentId: e.departmentId,
  name: e.name,
  isActive: e.isActive,
  ...SYNTHETIC,
});
const process_ = (p: Process) => ({
  processId: p.processId,
  departmentId: p.departmentId,
  name: p.name,
  minQualifiedOperators: p.minQualifiedOperators,
  criticalityRating: p.criticalityRating,
  isActive: p.isActive,
  ...SYNTHETIC,
});
const workstation = (w: Workstation) => ({ workstationId: w.workstationId, processId: w.processId, name: w.name, isActive: w.isActive });

const sameName = (name: string) => ({ equals: name, mode: "insensitive" as const });

async function activeDepartment(departmentId: number) {
  const d = await prisma.department.findUnique({ where: { departmentId } });
  if (!d) throw new HttpError(400, "Department not found.");
  if (!d.isActive) throw new HttpError(409, "The selected department is inactive.");
}

async function activeProcess(processId: number) {
  const p = await prisma.process.findUnique({ where: { processId } });
  if (!p) throw new HttpError(400, "Process not found.");
  if (!p.isActive) throw new HttpError(409, "The selected process is inactive.");
}

async function mustFind<T>(row: Promise<T | null>, what: string): Promise<T> {
  const found = await row;
  if (!found) throw new HttpError(404, `${what} not found.`);
  return found;
}

const reactivateMessage = (e: unknown) => `Cannot reactivate: ${(e as Error).message.toLowerCase()}`;

// ---------------------------------------------------------------- departments (FR-5)

const departmentInput = z.object({ name: nameField("department") });

masterDataRouter.get("/departments", async (_req, res) => {
  const rows = await prisma.department.findMany({ orderBy: { departmentId: "asc" } });
  res.json(rows.map(department));
});

masterDataRouter.post("/departments", adminOnly, async (req, res) => {
  const { name } = departmentInput.parse(req.body);
  if (await prisma.department.findFirst({ where: { name: sameName(name) } }))
    throw new HttpError(409, "A department with this name already exists.");
  res.status(201).json(department(await prisma.department.create({ data: { name } })));
});

masterDataRouter.patch("/departments/:id", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const { name } = departmentInput.parse(req.body);
  await mustFind(prisma.department.findUnique({ where: { departmentId: id } }), "Department");
  if (await prisma.department.findFirst({ where: { name: sameName(name), NOT: { departmentId: id } } }))
    throw new HttpError(409, "A department with this name already exists.");
  res.json(department(await prisma.department.update({ where: { departmentId: id }, data: { name } })));
});

masterDataRouter.patch("/departments/:id/status", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const { isActive } = statusSchema.parse(req.body);
  await mustFind(prisma.department.findUnique({ where: { departmentId: id } }), "Department");
  if (!isActive) {
    const [activeEmployees, activeProcesses] = await Promise.all([
      prisma.employee.count({ where: { departmentId: id, isActive: true } }),
      prisma.process.count({ where: { departmentId: id, isActive: true } }),
    ]);
    if (activeEmployees || activeProcesses)
      throw new HttpError(
        409,
        `Deactivate or move its ${activeEmployees} active employee(s) and ${activeProcesses} active process(es) first.`,
      );
  }
  res.json(department(await prisma.department.update({ where: { departmentId: id }, data: { isActive } })));
});

// ---------------------------------------------------------------- employees (FR-6)

const employeeInput = z.object({ name: nameField("employee"), departmentId: z.number().int().positive() });

masterDataRouter.get("/employees", async (req: Request, res) => {
  const user = req.user!;
  // FR-17: without list permission a user only ever receives their own record.
  const seesAll = hasPermission(user, "master_data.view") || hasPermission(user, "competency.view");
  const where = seesAll ? {} : { employeeId: user.employeeId ?? -1 };
  const rows = await prisma.employee.findMany({ where, orderBy: { employeeId: "asc" } });
  res.json(rows.map(employee));
});

masterDataRouter.post("/employees", adminOnly, async (req, res) => {
  const input = employeeInput.parse(req.body);
  await activeDepartment(input.departmentId);
  res.status(201).json(employee(await prisma.employee.create({ data: input })));
});

masterDataRouter.patch("/employees/:id", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const input = employeeInput.parse(req.body);
  const row = await mustFind(prisma.employee.findUnique({ where: { employeeId: id } }), "Employee");
  if (input.departmentId !== row.departmentId) await activeDepartment(input.departmentId);
  res.json(employee(await prisma.employee.update({ where: { employeeId: id }, data: input })));
});

masterDataRouter.patch("/employees/:id/status", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const { isActive } = statusSchema.parse(req.body);
  const row = await mustFind(prisma.employee.findUnique({ where: { employeeId: id } }), "Employee");
  if (isActive) await activeDepartment(row.departmentId).catch((e) => Promise.reject(new HttpError(409, reactivateMessage(e))));
  res.json(employee(await prisma.employee.update({ where: { employeeId: id }, data: { isActive } })));
});

// ---------------------------------------------------------------- processes (FR-7, FR-9, FR-10)

// Minimum operators and the 1-5 criticality scale are HICOM placeholders (O-02).
const processInput = z.object({
  name: nameField("process"),
  departmentId: z.number().int().positive(),
  minQualifiedOperators: z.number().int().min(1, "At least 1 qualified operator.").max(50, "50 or fewer."),
  criticalityRating: z.number().int().min(1, "Between 1 and 5.").max(5, "Between 1 and 5."),
});

masterDataRouter.get("/processes", async (_req, res) => {
  const rows = await prisma.process.findMany({ orderBy: { processId: "asc" } });
  res.json(rows.map(process_));
});

masterDataRouter.post("/processes", adminOnly, async (req, res) => {
  const input = processInput.parse(req.body);
  await activeDepartment(input.departmentId);
  if (await prisma.process.findFirst({ where: { departmentId: input.departmentId, name: sameName(input.name) } }))
    throw new HttpError(409, "This department already has a process with this name.");
  res.status(201).json(process_(await prisma.process.create({ data: input })));
});

masterDataRouter.patch("/processes/:id", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const input = processInput.parse(req.body);
  const row = await mustFind(prisma.process.findUnique({ where: { processId: id } }), "Process");
  if (input.departmentId !== row.departmentId) await activeDepartment(input.departmentId);
  if (
    await prisma.process.findFirst({
      where: { departmentId: input.departmentId, name: sameName(input.name), NOT: { processId: id } },
    })
  )
    throw new HttpError(409, "This department already has a process with this name.");
  res.json(process_(await prisma.process.update({ where: { processId: id }, data: input })));
});

masterDataRouter.patch("/processes/:id/status", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const { isActive } = statusSchema.parse(req.body);
  const row = await mustFind(prisma.process.findUnique({ where: { processId: id } }), "Process");
  if (isActive) {
    await activeDepartment(row.departmentId).catch((e) => Promise.reject(new HttpError(409, reactivateMessage(e))));
  } else {
    const activeWorkstations = await prisma.workstation.count({ where: { processId: id, isActive: true } });
    if (activeWorkstations) throw new HttpError(409, `Deactivate its ${activeWorkstations} active workstation(s) first.`);
  }
  res.json(process_(await prisma.process.update({ where: { processId: id }, data: { isActive } })));
});

// ---------------------------------------------------------------- workstations (FR-8)

const workstationInput = z.object({ name: nameField("workstation"), processId: z.number().int().positive() });

masterDataRouter.get("/workstations", async (_req, res) => {
  const rows = await prisma.workstation.findMany({ orderBy: { workstationId: "asc" } });
  res.json(rows.map(workstation));
});

masterDataRouter.post("/workstations", adminOnly, async (req, res) => {
  const input = workstationInput.parse(req.body);
  await activeProcess(input.processId);
  if (await prisma.workstation.findFirst({ where: { processId: input.processId, name: sameName(input.name) } }))
    throw new HttpError(409, "This process already has a workstation with this name.");
  res.status(201).json(workstation(await prisma.workstation.create({ data: input })));
});

masterDataRouter.patch("/workstations/:id", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const input = workstationInput.parse(req.body);
  const row = await mustFind(prisma.workstation.findUnique({ where: { workstationId: id } }), "Workstation");
  if (input.processId !== row.processId) await activeProcess(input.processId);
  if (
    await prisma.workstation.findFirst({
      where: { processId: input.processId, name: sameName(input.name), NOT: { workstationId: id } },
    })
  )
    throw new HttpError(409, "This process already has a workstation with this name.");
  res.json(workstation(await prisma.workstation.update({ where: { workstationId: id }, data: input })));
});

masterDataRouter.patch("/workstations/:id/status", adminOnly, async (req, res) => {
  const id = idParam(req.params.id);
  const { isActive } = statusSchema.parse(req.body);
  const row = await mustFind(prisma.workstation.findUnique({ where: { workstationId: id } }), "Workstation");
  if (isActive) await activeProcess(row.processId).catch((e) => Promise.reject(new HttpError(409, reactivateMessage(e))));
  res.json(workstation(await prisma.workstation.update({ where: { workstationId: id }, data: { isActive } })));
});
