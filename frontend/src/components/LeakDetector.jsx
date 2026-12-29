import React, { useEffect, useState } from "react";
import { LineChart, Line, ResponsiveContainer } from "recharts";
import { killProcess } from "../hooks/useSystemStats";

/* -------------------------- sparkline -------------------------- */

function Sparkline({ data }) {
  if (!data || data.length < 2) {
    return <span className="muted">—</span>;
  }

  return (
    <div style={{ width: 100, height: 30 }} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <Line
            dataKey="rss_mb"
            stroke="var(--accent)"
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/* -------------------------- main panel -------------------------- */

export default function LeakDetector() {
  const [data, setData] = useState(null);
  const [busyPid, setBusyPid] = useState(null);
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null); // { pid, name }
  const [retryTick, setRetryTick] = useState(0);

  async function load() {
    try {
      setLoading(true);
      setError(null);
      const r = await fetch("/api/insights/leaks");
      if (!r.ok) throw new Error("Failed to load leak data");
      const j = await r.json();
      setData(j);
    } catch (e) {
      setError(e.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryTick]);

  const askKill = (pid, name) => {
    setConfirm({ pid, name });
  };

  const handleKill = async () => {
    if (!confirm) return;
    const { pid, name } = confirm;
    setConfirm(null);
    setBusyPid(pid);
    setMsg(null);

    try {
      const r = await killProcess(pid);
      setMsg({ type: "ok", text: r.message || `Stopped ${name} (PID ${pid})` });
      await load();
    } catch (e) {
      setMsg({ type: "err", text: e.message || "Failed to stop process" });
    } finally {
      setBusyPid(null);
    }
  };

  if (loading) {
    return (
      <div className="insights-panel" aria-busy="true">
        <div className="empty-state">
          <div className="empty-icon">⏳</div>
          <div className="empty-title">Analyzing memory samples…</div>
          <div className="empty-desc">
            Fitting linear regression over last 24 hours of RSS samples.
          </div>
        </div>
      </div>
    );
  }

  if (error && !data) {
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

  const suspects = data.suspects || [];

  return (
    <div className="insights-panel">
      <div className="insight-header-row">
        <div>
          <h3>Memory Leak Detector</h3>
          <p className="hint">
            How this works: every 5 seconds we record each process&apos;s RSS.
            We fit a linear trend over at least 30 minutes. If RSS grows faster
            than <b>{data.threshold_mb_per_hour} MB/hour</b> and is mostly
            non-decreasing, it is flagged as a suspected leak.
          </p>
        </div>
      </div>

      {msg && (
        <div className={`banner ${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      {suspects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">✓</div>
          <div className="empty-title">No suspected memory leaks detected</div>
          <div className="empty-desc">
            All processes are stable over the observation window.
          </div>
        </div>
      ) : (
        <table className="mini-table">
          <thead>
            <tr>
              <th>Process</th>
              <th>PID</th>
              <th>Start</th>
              <th>Now</th>
              <th>Growth</th>
              <th>Rate</th>
              <th>Duration</th>
              <th>Trend</th>
              <th>Risk</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            {suspects.map((s) => (
              <tr key={`${s.pid}-${s.created}`}>
                <td title={s.name}>{s.name}</td>
                <td className="mono">{s.pid}</td>
                <td className="mono">{s.rss_start_mb} MB</td>
                <td className="mono">{s.rss_now_mb} MB</td>
                <td className="mono">+{s.growth_mb} MB</td>
                <td className="mono">{s.slope_mb_per_hour} MB/h</td>
                <td className="mono">{s.duration_minutes} min</td>
                <td>
                  <Sparkline data={s.sparkline} />
                </td>
                <td>
                  <span
                    className={`badge risk-${(s.risk || "low").toLowerCase()}`}
                  >
                    {s.risk}
                  </span>
                </td>
                <td>
                  <button
                    className="kill-btn"
                    disabled={busyPid === s.pid}
                    aria-label={`Stop suspected leaking process ${s.name}`}
                    onClick={() => askKill(s.pid, s.name)}
                  >
                    {busyPid === s.pid ? "…" : "Stop process"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {confirm && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leak-confirm-title"
          onClick={() => setConfirm(null)}
        >
          <div
            className="modal-box"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="leak-confirm-title">Confirm Stop Process</h2>
            <p>
              Stop suspected leaking process <b>{confirm.name}</b> (PID{" "}
              {confirm.pid})? This action cannot be undone.
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 16,
              }}
            >
              <button
                className="close-btn"
                style={{ width: "auto", padding: "6px 14px" }}
                onClick={() => setConfirm(null)}
              >
                Cancel
              </button>
              <button className="kill-btn" onClick={handleKill}>
                Yes, Stop
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}