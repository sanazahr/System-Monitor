import React, { useEffect, useState } from "react";
import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { fmtTime } from "./format";

export default function BaselinePanel() {
  const [baseline, setBaseline] = useState(null);
  const [series, setSeries] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [metric, setMetric] = useState("cpu");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let cancel = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);

        const [bRes, sRes, aRes] = await Promise.all([
          fetch("/api/insights/baseline"),
          fetch(`/api/insights/series?metric=${metric}`),
          fetch("/api/insights/anomalies"),
        ]);

        if (!bRes.ok || !sRes.ok || !aRes.ok) {
          throw new Error("Failed to fetch baseline data from backend");
        }

        const [b, s, a] = await Promise.all([
          bRes.json(),
          sRes.json(),
          aRes.json(),
        ]);

        if (cancel) return;

        setBaseline(b);
        setSeries(
          (s || []).map((p) => ({ ...p, time: fmtTime(p.ts) }))
        );
        setAnomalies(a || []);
      } catch (e) {
        if (!cancel) setError(e.message || "Unknown error");
      } finally {
        if (!cancel) setLoading(false);
      }
    }

    load();
    return () => {
      cancel = true;
    };
  }, [metric, retryTick]);

  if (loading) {
    return (
      <div className="insights-panel" aria-busy="true">
        <div className="empty-state">
          <div className="empty-icon">⏳</div>
          <div className="empty-title">Loading baseline analysis…</div>
          <div className="empty-desc">
            Computing mean and standard deviation per hour…
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="insights-panel">
        <div className="error-state">
          <div>⚠ Could not load baseline: {error}</div>
          <button
            className="close-btn"
            style={{ width: "auto", padding: "6px 14px" }}
            onClick={() => setRetryTick((t) => t + 1)}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!baseline) {
    return (
      <div className="insights-panel">
        <div className="empty-state">
          <div className="empty-title">No baseline data available</div>
        </div>
      </div>
    );
  }

  const learning = baseline.learning_complete;
  const conf = baseline.confidence_pct ?? 0;
  const days = baseline.days_of_data ?? 0;

  return (
    <div className="insights-panel">
      <div className="insight-header-row">
        <div>
          <h3>Personal Baseline</h3>
          <p className="hint">
            How this works: we learn what is &quot;normal&quot; for each hour
            of the day (weekdays vs weekends) from your history. A reading is
            flagged as unusual when it is more than 2 standard deviations above
            normal (z-score &gt; 2).
          </p>
        </div>

        <div className="learning-badge" aria-live="polite">
          <div className="learning-title">
            {learning ? "✓ Learning complete" : "Still learning…"}
          </div>
          <div className="learning-meta">
            Confidence: <b>{conf}%</b> · based on {days} day(s) of data
          </div>
          <div className="learning-bar" aria-hidden="true">
            <div
              className="learning-fill"
              style={{ width: `${Math.min(100, conf)}%` }}
            />
          </div>
        </div>
      </div>

      {!learning && (
        <div className="banner warn" role="status">
          Still learning — need at least 24 hours of history for full
          confidence. Charts and anomalies below are based on whatever data is
          available so far.
        </div>
      )}

      <div className="dropdown-row">
        <label htmlFor="baseline-metric">Metric:</label>
        <select
          id="baseline-metric"
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
        >
          <option value="cpu">CPU %</option>
          <option value="memory">Memory %</option>
          <option value="disk">Disk %</option>
          <option value="swap">Swap %</option>
        </select>
      </div>

      {series.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📈</div>
          <div className="empty-title">Collecting baseline series…</div>
          <div className="empty-desc">
            Waiting for enough history points to plot the normal band.
          </div>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart
            data={series}
            margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis
              dataKey="time"
              tick={{ fill: "var(--chart-tick)", fontSize: 10 }}
              minTickGap={40}
            />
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
            <Area
              dataKey="band_low"
              stroke="none"
              fill="var(--accent-2)"
              fillOpacity={0.08}
              name="normal band"
            />
            <Area
              dataKey="band_high"
              stroke="none"
              fill="var(--accent-2)"
              fillOpacity={0.08}
              legendType="none"
            />
            <Line
              dataKey="mean"
              stroke="var(--accent-2)"
              strokeWidth={1.5}
              dot={false}
              name="normal mean"
            />
            <Line
              dataKey="actual"
              stroke="var(--accent)"
              strokeWidth={2}
              dot={false}
              name="actual"
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}

      <h3 style={{ marginTop: 20 }}>Recent Anomalies</h3>

      {anomalies.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">✓</div>
          <div className="empty-title">No unusual activity detected yet</div>
          <div className="empty-desc">
            Readings are within normal range for this hour.
          </div>
        </div>
      ) : (
        <table className="mini-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Metric</th>
              <th>Actual</th>
              <th>Normal</th>
              <th>Z-score</th>
              <th>Severity</th>
            </tr>
          </thead>
          <tbody>
            {anomalies.slice(0, 15).map((a, i) => (
              <tr key={i}>
                <td className="mono">{fmtTime(a.ts)}</td>
                <td>{String(a.metric || "").toUpperCase()}</td>
                <td className="mono">{a.actual}%</td>
                <td className="mono">
                  {a.normal_mean} ± {a.normal_std}
                </td>
                <td className="mono">{a.z_score}</td>
                <td>
                  <span className={`badge sev-${a.severity}`}>
                    {a.severity}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}