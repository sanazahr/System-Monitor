import React from "react";

const THRESHOLDS = [
  { key: "cpu", label: "CPU", warn: 70, crit: 90, get: (s) => s.cpu.percent },
  { key: "memory", label: "Memory", warn: 75, crit: 92, get: (s) => s.memory.percent },
  { key: "disk", label: "Disk", warn: 80, crit: 95, get: (s) => s.disk.percent },
  { key: "swap", label: "Swap", warn: 70, crit: 90, get: (s) => s.swap.percent },
];

export default function AlertsPanel({ snapshot }) {
  if (!snapshot) return null;
  const alerts = [];
  for (const t of THRESHOLDS) {
    const val = t.get(snapshot);
    if (val >= t.crit) alerts.push({ level: "crit", text: `${t.label} critical: ${val.toFixed(1)}%` });
    else if (val >= t.warn) alerts.push({ level: "warn", text: `${t.label} high: ${val.toFixed(1)}%` });
  }

  return (
    <div className="alerts-panel">
      <h3>Active Alerts</h3>
      {alerts.length === 0 ? (
        <div className="all-good">✓ All systems normal</div>
      ) : (
        <ul>
          {alerts.map((a, i) => (
            <li key={i} className={`alert-${a.level}`}>
              <span className="alert-dot" /> {a.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}