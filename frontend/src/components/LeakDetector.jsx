import React, { useEffect, useState } from "react";
import { LineChart, Line, ResponsiveContainer } from "recharts";
import { killProcess } from "../hooks/useSystemStats";

/* -------------------------- sparkline -------------------------- */

function Sparkline({ data }) {
  if (!data || data.length < 2) {
    return <span className="muted">—</span>;
  }

  return (
    <div style={{ width: 100, height: 30 }}>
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

  async function load() {
    try {
      setLoading(true);
      const r = await fetch("/api/insights/leaks");
      const j = await r.json();
      setData(j);
    } catch (e) {
      setMsg({ type: "err", text: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const handleKill = async (pid, name) => {
    if (
      !window.confirm(
        `Stop suspected leaking process ${name} (PID ${pid})?`
      )
    ) {
      return;
    }

    setBusyPid(pid);
    setMsg(null);

    try {
      const r = await killProcess(pid);
      setMsg({ type: "ok", text: r.message || `Stopped PID ${pid}` });
      await load();
    } catch (e) {
      setMsg({ type: "err", text: e.message });
    } finally {
      setBusyPid(null);
    }
  };

  if (loading) {
    return <div className="empty">Analyzing memory samples…</div>;
  }

  if (!data) return null;

  const suspects = data.suspects || [];

  return (
    <div className="insights-panel">
      <div className="insight-header-row">
        <div>
          <h3>Memory Leak Detector</h3>
          <p className="hint">
            How this works: every 5 seconds we record each process's RSS. We
            fit a linear trend over at least 30 minutes. If RSS grows faster
            than <b>{data.threshold_mb_per_hour} MB/hour</b> and is mostly
            non-decreasing, it is flagged as a suspected leak.
          </p>
        </div>
      </div>

      {msg && <div className={`banner ${msg.type}`}>{msg.text}</div>}

      {suspects.length === 0 ? (
        <div className="empty">No suspected memory leaks detected. ✓</div>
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
                  <span className={`badge risk-${(s.risk || "low").toLowerCase()}`}>
                    {s.risk}
                  </span>
                </td>
                <td>
                  <button
                    className="kill-btn"
                    disabled={busyPid === s.pid}
                    onClick={() => handleKill(s.pid, s.name)}
                  >
                    {busyPid === s.pid ? "…" : "Stop process"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}