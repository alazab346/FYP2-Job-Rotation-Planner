// Master data (FR-5 to FR-10) through the real API, or the in-browser mock when
// VITE_AUTH_MODE=mock (the mock has no session cookie for the API to check).
import type { Department, Employee, Process, Workstation } from "@job-planner/shared";
import { authMode } from "./auth";
import { apiRequest } from "./http";
import * as mock from "./mock/server";
import type { DepartmentInput, EmployeeInput, ProcessInput, WorkstationInput } from "./mock/server";

const real = authMode === "api";
const status = (isActive: boolean) => ({ method: "PATCH", body: { isActive } });

export const getDepartments = () => (real ? apiRequest<Department[]>("/departments") : mock.getDepartments());
export const createDepartment = (input: DepartmentInput) =>
  real ? apiRequest<Department>("/departments", { method: "POST", body: input }) : mock.createDepartment(input);
export const updateDepartment = (id: number, input: DepartmentInput) =>
  real ? apiRequest<Department>(`/departments/${id}`, { method: "PATCH", body: input }) : mock.updateDepartment(id, input);
export const setDepartmentActive = (id: number, isActive: boolean) =>
  real ? apiRequest<Department>(`/departments/${id}/status`, status(isActive)) : mock.setDepartmentActive(id, isActive);

export const getEmployees = () => (real ? apiRequest<Employee[]>("/employees") : mock.getEmployees());
export const createEmployee = (input: EmployeeInput) =>
  real ? apiRequest<Employee>("/employees", { method: "POST", body: input }) : mock.createEmployee(input);
export const updateEmployee = (id: number, input: EmployeeInput) =>
  real ? apiRequest<Employee>(`/employees/${id}`, { method: "PATCH", body: input }) : mock.updateEmployee(id, input);
export const setEmployeeActive = (id: number, isActive: boolean) =>
  real ? apiRequest<Employee>(`/employees/${id}/status`, status(isActive)) : mock.setEmployeeActive(id, isActive);

export const getProcesses = () => (real ? apiRequest<Process[]>("/processes") : mock.getProcesses());
export const createProcess = (input: ProcessInput) =>
  real ? apiRequest<Process>("/processes", { method: "POST", body: input }) : mock.createProcess(input);
export const updateProcess = (id: number, input: ProcessInput) =>
  real ? apiRequest<Process>(`/processes/${id}`, { method: "PATCH", body: input }) : mock.updateProcess(id, input);
export const setProcessActive = (id: number, isActive: boolean) =>
  real ? apiRequest<Process>(`/processes/${id}/status`, status(isActive)) : mock.setProcessActive(id, isActive);

export const getWorkstations = () => (real ? apiRequest<Workstation[]>("/workstations") : mock.getWorkstations());
export const createWorkstation = (input: WorkstationInput) =>
  real ? apiRequest<Workstation>("/workstations", { method: "POST", body: input }) : mock.createWorkstation(input);
export const updateWorkstation = (id: number, input: WorkstationInput) =>
  real ? apiRequest<Workstation>(`/workstations/${id}`, { method: "PATCH", body: input }) : mock.updateWorkstation(id, input);
export const setWorkstationActive = (id: number, isActive: boolean) =>
  real ? apiRequest<Workstation>(`/workstations/${id}/status`, status(isActive)) : mock.setWorkstationActive(id, isActive);
