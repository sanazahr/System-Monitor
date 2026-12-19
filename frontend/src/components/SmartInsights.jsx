import React, { useEffect, useState, useCallback } from "react";
import BaselinePanel from "./BaselinePanel";
import LeakDetector from "./LeakDetector";
import ForecastPanel from "./ForecastPanel";


const SUB_TABS = [
  { id: "baseline", label: "Baseline & Anomalies" },
  { id: "leaks", label: "Memory Leaks" },
  { id: "forecast", label: "Forecast" },
];

const REFRESH_MS = 45000;

export default function SmartInsights() {
  const [tab, setTab] = useState("baseline");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="insights-section">
      <div className="section-header">
        <h2>Smart Insights</h2>
        <div className="proc-tabs">
          {SUB_TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "active" : ""}
                    onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>
      <p className="hint">
        Learns from stored history — gets smarter the longer the app runs.
        Auto-refreshes every 45 seconds.
      </p>
      {tab === "baseline" && <BaselinePanel key={`b-${tick}`} />}
      {tab === "leaks" && <LeakDetector key={`l-${tick}`} />}
      {tab === "forecast" && <ForecastPanel key={`f-${tick}`} />}
    </section>
  );
}