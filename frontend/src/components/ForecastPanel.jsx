import React, { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { fmtTime } from "./format";

function formatEta(ts) {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/* -------------------------- forecast card -------------------------- */

function ForecastCard({ title, data }) {
  if (!data) return null;

  if (data.status === "insufficient_data") {
    return (
      <div className="forecast-card">
        <h4>{title}</h4>
        <div className="forecast-status muted">Not enough data yet</div>
        <p className="hint">
          {data.message || "Need more history to fit a trend line."}
        </p>
      </div>
    );
  }

  if (data.status === "no_risk") {
    return (
      <div className="forecast-card">
        <h4>{title}</h4>
        <div className="forecast-status ok">✓ No risk detected</div>
        <p className="hint">
          {data.message} (Current: {data.current_pct}%)
        </p>
      </div>
    );
  }

  if (data.status === "full_now") {
    return (
      <div className="forecast-card crit">
        <h4>{title}</h4>
        <div className="forecast-status crit">Resource is full</div>
        <p className="hint">Current: {data.current_pct}%</p>
      </div>
    );
  }

  return (
    <div className="forecast-card">
      <h4>{title}</h4>

      <div className="forecast-eta">
        Full in ~<b>{data.eta_days} days</b>
      </div>

      <div className="forecast-date">around {formatEta(data.eta_ts)}</div>

      <div className="forecast-meta">
        Current: <b>{data.current_pct}%</b> · Rate:{" "}
        <b>{data.slope_pct_per_hour}%/h</b>
        {data.gb_per_day && (
          <>
            {" "}
            · <b>{data.gb_per_day} GB/day</b>
          </>
        )}
      </div>

      <div
        className={`confidence conf-${(data.confidence || "low").toLowerCase()}`}
      >
        Confidence: {data.confidence} (R²={data.r2})
      </div>
    </div>
  );
}

/* -------------------------- forecast chart -------------------------- */

function ForecastChart({ data, title }) {
  if (!data || !data.series) return null;

  const chartData = data.series.map((p) => ({
    time: fmtTime(p.ts),
    actual: p.actual,
    forecast: p.forecast,
  }));

  return (
    <div className="chart-wrap" style={{ marginTop: 12 }}>
      <div className="chart-header">
        <span className="chart-label">{title} — trend + forecast</span>
      </div>

      <ResponsiveContainer width="100%" height={240}>
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />

          <XAxis
            dataKey="time"
            tick={{ fill: "var(--chart-tick)", fontSize: 10 }}
            minTickGap={50}
          />

          <YAxis
            domain={[0, 100]}
            tick={{ fill: "var(--chart-tick)", fontSize: 10 }}
          />

          <Tooltip
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              borderRadius: 8,
              color: "var(--text)",
            }}
          />

          <Legend wrapperStyle={{ fontSize: 12 }} />

          <Line
            dataKey="actual"
            stroke="var(--accent)"
            strokeWidth={2}
            dot={false}
            name="actual"
            isAnimationActive={false}
          />

          <Line
            dataKey="forecast"
            stroke="var(--accent-2)"
            strokeWidth={2}
            strokeDasharray="5 5"
            dot={false}
            name="forecast"
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* -------------------------- main panel -------------------------- */

export default function ForecastPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let cancel = false;

    async function load() {
      try {
        setLoading(true);
        setError(null);
        const r = await fetch("/api/insights/forecast");
        if (!r.ok) throw new Error("Failed to fetch forecast");
        const j = await r.json();

        if (!cancel) {
          setData(j);
        }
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
  }, [retryTick]);

  if (loading) {
    return (
      <div className="insights-panel" aria-busy="true">
        <div className="empty-state">
          <div className="empty-icon">⏳</div>
          <div className="empty-title">Fitting forecast…</div>
          <div className="empty-desc">
            Running linear regression over disk and memory history.
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="insights-panel">
        <div className="error-state">
          <div>⚠ {error}</div>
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

  if (!data) return null;

  const noSeries =
    !data.disk?.series && !data.memory?.series;

  return (
    <div className="insights-panel">
      <div className="insight-header-row">
        <div>
          <h3>When Will It Run Out?</h3>
          <p className="hint">
            How this works: we fit a linear trend to your recent memory and
            disk usage and project it forward. Confidence is based on how well
            the line fits (R²) and how much data we have.
          </p>
        </div>
      </div>

      <div className="forecast-grid">
        <ForecastCard title="Disk" data={data.disk} />
        <ForecastCard title="Memory" data={data.memory} />
      </div>

      {noSeries && (
        <div className="empty-state">
          <div className="empty-icon">📊</div>
          <div className="empty-title">No forecast chart yet</div>
          <div className="empty-desc">
            Need at least 1 minute of history to plot the projection.
          </div>
        </div>
      )}

      {data.disk?.series && <ForecastChart data={data.disk} title="Disk" />}

      {data.memory?.series && (
        <ForecastChart data={data.memory} title="Memory" />
      )}
    </div>
  );
}