import React, { useState } from "react";
import { killProcess, pauseProcess, resumeProcess } from "../hooks/useSystemStats";
import { fmtBytes, fmtDateTime } from "./format";

export default function ProcessTable({ processes = [], onKill }) {
  const [busyPid, setBusyPid] = useState(null);
  const [msg, setMsg] = useState(null);
  const [sort, setSort] = useState({ key: "cpu", dir: "desc" });

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));

  const sorted = [...processes].sort((a, b) => {
    const av = a[sort.key] ?? 0;
    const bv = b[sort.key] ?? 0;
    return sort.dir === "asc" ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
  });

  const runAction = async (pid, name, kind) => {
    const verb = kind === "kill" ? "Stop" : kind === "pause" ? "Pause" : "Resume";
    if (!window.confirm(`${verb} ${name} (PID ${pid})?`)) return;
    setBusyPid(pid);
    setMsg(null);
    try {
      const fn = kind === "kill" ? killProcess : kind === "pause" ? pauseProcess : resumeProcess;
      const r = await fn(pid);
      setMsg({ type: "ok", text: r.message || `${verb}ed PID ${pid}` });
      if (onKill) onKill();
    } catch (e) {
      setMsg({ type: "err", text: e.message });
    } finally {
      setBusyPid(null);
    }
  };

  return (
    <div className="process-table">
      {msg && <div className={`banner ${msg.type}`}>{msg.text}</div>}
      <table>
        <thead>
          <tr>
            <th onClick={() => toggleSort("pid")}>PID</th>
            <th onClick={() => toggleSort("name")}>Name</th>
            <th onClick={() => toggleSort("user")}>User</th>
            <th onClick={() => toggleSort("cpu")}>CPU %</th>
            <th onClick={() => toggleSort("memory")}>Mem %</th>
            <th onClick={() => toggleSort("memory_rss")}>RSS</th>
            <th onClick={() => toggleSort("threads")}>Thr</th>
            <th onClick={() => toggleSort("created")}>Started</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.pid}>
              <td className="mono">{p.pid}</td>
              <td className="name-cell" title={p.cmdline}>{p.name}</td>
              <td>{p.user}</td>
              <td className="mono">{p.cpu}</td>
              <td className="mono">{p.memory}</td>
              <td className="mono">{fmtBytes(p.memory_rss)}</td>
              <td className="mono">{p.threads}</td>
              <td className="mono">{fmtDateTime(p.created)}</td>
              <td><span className={`badge status-${p.status}`}>{p.status}</span></td>
              <td className="actions-cell">
                <button
                  className="pause-btn"
                  disabled={busyPid === p.pid}
                  onClick={() => runAction(p.pid, p.name, p.paused ? "resume" : "pause")}
                >
                  {busyPid === p.pid ? "…" : p.paused ? "Resume" : "Pause"}
                </button>
                <button
                  className="kill-btn"
                  disabled={busyPid === p.pid}
                  onClick={() => runAction(p.pid, p.name, "kill")}
                >
                  {busyPid === p.pid ? "…" : "Kill"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length === 0 && <div className="empty">No processes</div>}
    </div>
  );
}