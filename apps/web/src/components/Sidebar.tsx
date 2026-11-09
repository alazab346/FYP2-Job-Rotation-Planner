export function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">JR</div>
        <div>
          <h2>SkillPlanner</h2>
          <span>HICOM Engineering</span>
        </div>
      </div>

      <p className="nav-label">WORKSPACE</p>
      <nav>
        <a className="active" href="#dashboard">▦ Dashboard</a>
        <a href="#employees">♙ Employees</a>
        <a href="#skills">◇ Skill Matrix</a>
        <a href="#coverage">▤ Backup Coverage</a>
        <a href="#planning">⇄ Rotation Planning</a>
        <a href="#reports">▧ Reports</a>
      </nav>

      <div className="sidebar-bottom">
        <div className="user-avatar">AD</div>
        <div>
          <strong>Administrator</strong>
          <span>System Manager</span>
        </div>
      </div>
    </aside>
  );
}
