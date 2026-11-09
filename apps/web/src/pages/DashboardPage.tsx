import { Coverage } from "../components/Coverage";
import { Metric } from "../components/Metric";
import { useApiHealth } from "../hooks/useApiHealth";

// Placeholder sample data (synthetic, illustrative only). Replaced by API data in later phases.
const employees = [
  { name: "Ahmad Faiz", department: "Assembly", skill: "Welding", current: 2, target: 3 },
  { name: "Nur Aisyah", department: "Quality", skill: "Inspection", current: 3, target: 4 },
  { name: "Daniel Lee", department: "Machining", skill: "CNC Operation", current: 1, target: 3 },
  { name: "Siti Aminah", department: "Assembly", skill: "Assembly", current: 2, target: 3 },
];

export function DashboardPage() {
  const { apiStatus, apiOnline } = useApiHealth();

  return (
    <main className="main">
      <header className="topbar">
        <div>
          <span className="breadcrumb">Workspace / Dashboard</span>
          <h1>Dashboard Overview</h1>
        </div>
        <div className="topbar-right">
          <span
            className="status-dot"
            style={{ background: apiOnline ? "#22b573" : "#e9a044" }}
          />
          {apiOnline ? "API Connected" : apiStatus}
        </div>
      </header>

      <section className="welcome">
        <div>
          <p className="eyebrow">WORKFORCE DEVELOPMENT</p>
          <h2>Good morning, Administrator</h2>
          <p>Monitor workforce competency and plan employee development.</p>
        </div>
        <button onClick={() => alert("Monthly planning will be available in a future stage.")}>
          + Create Monthly Plan
        </button>
      </section>

      <section className="metrics">
        <Metric label="Total Employees" value="48" note="Across all departments" />
        <Metric label="Skill Gaps Identified" value="26" note="Require development" />
        <Metric label="Critical Processes" value="8" note="Require backup coverage" />
        <Metric label="Training Planned" value="12" note="This month" />
      </section>

      <section className="content-grid">
        <div className="panel employee-panel">
          <div className="panel-heading">
            <div>
              <h3>Employee Skill Gaps</h3>
              <p>Sample competency assessment records</p>
            </div>
            <a href="#employees">View all →</a>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>EMPLOYEE</th>
                  <th>DEPARTMENT</th>
                  <th>SKILL</th>
                  <th>LEVEL</th>
                  <th>GAP</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => {
                  const gap = Math.max(0, employee.target - employee.current);
                  return (
                    <tr key={employee.name}>
                      <td className="employee-name">{employee.name}</td>
                      <td>{employee.department}</td>
                      <td>{employee.skill}</td>
                      <td>{employee.current} / {employee.target}</td>
                      <td>
                        <span className={gap > 0 ? "gap-badge" : "complete-badge"}>
                          {gap > 0 ? `+${gap}` : "Complete"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel coverage-panel" id="coverage">
          <div className="panel-heading">
            <div>
              <h3>Backup Coverage</h3>
              <p>Illustrative process coverage</p>
            </div>
          </div>

          <Coverage process="Welding" coverage={60} />
          <Coverage process="CNC Operation" coverage={35} />
          <Coverage process="Quality Inspection" coverage={85} />
          <Coverage process="Assembly" coverage={100} />

          <div className="legend">
            <span className="risk-dot" /> Low coverage needs attention
          </div>
        </div>
      </section>

      <footer>
        Job Rotation & Multi-Skill Development Planner
        <span>Academic Project · FYP</span>
      </footer>
    </main>
  );
}
