export function Coverage({ process, coverage }: { process: string; coverage: number }) {
  return (
    <div className="coverage-item">
      <div className="coverage-label">
        <strong>{process}</strong>
        <span>{coverage}%</span>
      </div>
      <div className="progress-track">
        <div
          className={`progress-fill ${coverage < 70 ? "low" : ""}`}
          style={{ width: `${coverage}%` }}
        />
      </div>
    </div>
  );
}
