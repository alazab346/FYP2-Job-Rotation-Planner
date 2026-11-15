import { useSearchParams } from "react-router";
import { Building2, Cog, MonitorCog, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/PageHeader";
import { SyntheticDataNotice } from "@/components/SyntheticDataNotice";
import { useDepartments, useEmployees, useProcesses, useWorkstations } from "@/api/queries";
import { DepartmentsTab } from "./DepartmentsTab";
import { EmployeesTab } from "./EmployeesTab";
import { ProcessesTab } from "./ProcessesTab";
import { WorkstationsTab } from "./WorkstationsTab";

const tabs = ["employees", "processes", "workstations", "departments"] as const;
type Tab = (typeof tabs)[number];

/** Administrator master data (FR-5 to FR-10). */
export function MasterDataPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = (tabs as readonly string[]).includes(requested ?? "") ? (requested as Tab) : "employees";

  const employees = useEmployees();
  const processes = useProcesses();
  const workstations = useWorkstations();
  const departments = useDepartments();
  const activeCount = (rows: { isActive: boolean }[] | undefined) => rows?.filter((r) => r.isActive).length;
  const counts: Record<Tab, number | undefined> = {
    employees: activeCount(employees.data),
    processes: activeCount(processes.data),
    workstations: activeCount(workstations.data),
    departments: activeCount(departments.data),
  };

  const triggers = [
    { value: "employees", label: "Employees", icon: Users },
    { value: "processes", label: "Processes", icon: Cog },
    { value: "workstations", label: "Workstations", icon: MonitorCog },
    { value: "departments", label: "Departments", icon: Building2 },
  ] as const;

  return (
    <>
      <PageHeader
        kicker="ADMINISTRATION"
        title="Master data"
        description="Maintain the departments, employees, processes and workstations of the pilot area. Records are deactivated, never deleted, so history stays intact."
      />
      <SyntheticDataNotice />

      <Tabs value={tab} onValueChange={(value) => setParams({ tab: value }, { replace: true })}>
        <TabsList className="mb-4 h-auto flex-wrap">
          {triggers.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="gap-2">
              <t.icon />
              {t.label}
              {counts[t.value] !== undefined && (
                <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">
                  {counts[t.value]}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <Card>
          <CardContent>
            <TabsContent value="employees">
              <EmployeesTab />
            </TabsContent>
            <TabsContent value="processes">
              <ProcessesTab />
            </TabsContent>
            <TabsContent value="workstations">
              <WorkstationsTab />
            </TabsContent>
            <TabsContent value="departments">
              <DepartmentsTab />
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>
    </>
  );
}
