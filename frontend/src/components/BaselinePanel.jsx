import React, { useEffect, useState } from "react";
import {
  ComposedChart, Line, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import { fmtTime } from "./format";

export default function BaselinePanel() {
  const [baseline, setBaseline] = useState(null);
  const [series, setSeries] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [metric, setMetric] = useState("cpu");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    async function load() {
      try {
        setLoading(true);
        const [b, s, a] = await Promise.all([
          fetch("/api/insights/baseline").then((r) => r.json()),
          fetch(`/api/insights/series?metric=${metric}`).then((r) => r.json()),
          fetch("/api/insights/anomalies").then((r) => r.json()),
        ]);
        if (cancel) return;
        setBaseline(b);
        setSeries(s.map((p) => ({ ...p, time: fmtTime(p.ts) })));
        setAnomalies(a);
        setError(null);
      } catch (e) {
        if (!cancel) setError(e.message);
      } finally {
        if (!cancel) setLoading(false);
      }
    }
    load();
    return () => { cancel = true; };
  }, [metric]);

  if (loading) return <div className="empty">Loading baseline…</div>;
  if (error) return <div className="banner err">Could not load baseline: {error}</div>;
  if (!baseline) return null;

  const learning = baseline.learning_complete;
  const conf = baseline.confidence_pct;
  const days = baseline.days_of_data;

  return (
    <div className="insights-panel">
      <div className="insight-header-row">
        <div>
          <h3>Personal Baseline</h3>
          <p className="hint">
            How this works: we learn what is "normal" for each hour of the day
            (weekdays vs weekends) from your history. A reading is flagged as
            unusual when it's more than 2 standard deviations above normal.
          </p>
        </div>
        <div className="learning-badge">
          <div className="learning-title">
            {learning ? "✓ Learning complete" : "Still learning…"}
          </div>
          <div className="learning-meta">
            Confidence: <b>{conf}%</b> · based on {days} day(s) of data
          </div>
          <div className="learning-bar">
            <div className="learning-fill" style={{ width: `${conf}%` }} />
          </div>
        </div>
      </div>

      {!learning && (
        <div className="banner warn">
          Still learning — need at least 24 hours of history for full confidence.
          Charts and anomalies below are based on whatever data is available so far.
        </div>
      )}

      <div className="dropdown-row">
        <label>Metric:</label>
        <select value={metric} onChange={(e) => setMetric(e.target.value)}>
          <option value="cpu">CPU %</option>
          <option value="memory">Memory %</option>
          <option value="disk">Disk %</option>
          <option value="swap">Swap %</option>
        </select>
      </div>

      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={series} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
          <XAxis dataKey="time" tick={{ fill: "var(--chart-tick)", fontSize: 10 }} minTickGap={40} />
          <YAxis tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />
          <Tooltip
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              borderRadius: 8,
              color: "var(--text)",
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Area dataKey="band_low" stroke="none" fill="var(--accent-2)" fillOpacity={0.08} name="normal band" />
          <Area dataKey="band_high" stroke="none" fill="var(--accent-2)" fillOpacity={0.08} legendType="none" />
          <Line dataKey="mean" stroke="var(--accent-2)" strokeWidth={1.5} dot={false} name="normal mean" />
          <Line dataKey="actual" stroke="var(--accent)" strokeWidth={2} dot={false} name="actual" />
        </ComposedChart>
      </ResponsiveContainer>

      <h3 style={{ marginTop: 20 }}>Recent Anomalies</h3>
      {anomalies.length === 0 ? (
        <div className="empty">No unusual activity detected yet.</div>
      ) : (
        <table className="mini-table">
          <thead>
            <tr>
              <th>Time</th><th>Metric</th><th>Actual</th><th>Normal</th><th>Z-score</th><th>Severity</th>
            </tr>
          </thead>
          <tbody>
            {anomalies.slice(0, 15).map((a, i) => (
              <tr key={i}>
                <td className="mono">{fmtTime(a.ts)}</td>
                <td>{a.metric.toUpperCase()}</td>
                <td className="mono">{a.actual}%</td>
                <td className="mono">{a.normal_mean} ± {a.normal_std}</td>
                <td className="mono">{a.z_score}</td>
                <td><span className={`badge sev-${a.severity}`}>{a.severity}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}