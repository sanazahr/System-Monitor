import React, { useEffect, useState } from "react";
import BaselinePanel from "./BaselinePanel";
import LeakDetector from "./LeakDetector";
import ForecastPanel from "./ForecastPanel";

const SUB_TABS = [
  { id: "baseline", label: "Baseline & Anomalies", screenId: "S8A" },
  { id: "leaks", label: "Memory Leaks", screenId: "S8B" },
  { id: "forecast", label: "Forecast", screenId: "S8C" },
];

const REFRESH_MS = 45000;

export default function SmartInsights() {
  const [tab, setTab] = useState("baseline");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  const activeSub = SUB_TABS.find((t) => t.id === tab);

  return (
    <section className="insights-section" aria-labelledby="insights-heading">
      <div className="section-header">
        <h2 id="insights-heading">
          Smart Insights <span className="screen-id-badge">S8</span>
          {activeSub && (
            <span className="screen-id-badge" style={{ marginLeft: 4 }}>
              {activeSub.screenId}
            </span>
          )}
        </h2>

        <div className="proc-tabs" role="tablist" aria-label="Smart insights sub-tabs">
          {SUB_TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              className={tab === t.id ? "active" : ""}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <p className="hint">
        Learns from stored history — gets smarter the longer the app runs. Auto-refreshes every 45 seconds.
        Press{" "}
        <kbd style={{ background: "var(--panel-2)", padding: "1px 6px", borderRadius: 4, border: "1px solid var(--border)" }}>
          Esc
        </kbd>{" "}
        in any drilldown to return.
      </p>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "baseline" && <BaselinePanel key={`b-${tick}`} />}
        {tab === "leaks" && <LeakDetector key={`l-${tick}`} />}
        {tab === "forecast" && <ForecastPanel key={`f-${tick}`} />}
      </div>
    </section>
  );
}