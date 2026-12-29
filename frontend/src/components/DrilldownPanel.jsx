import React, { useMemo, useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { fmtBytes, fmtRate, fmtPct, fmtDateTime } from "./format";

/* -------------------------- helpers -------------------------- */

function processRows(procs, mode) {
  const arr = [...procs];

  if (mode === "size") {
    arr.sort((a, b) => (b.memory_rss || 0) - (a.memory_rss || 0));
  } else if (mode === "data") {
    arr.sort(
      (a, b) =>
        (b.io_read || 0) + (b.io_write || 0) -
        ((a.io_read || 0) + (a.io_write || 0))
    );
  } else if (mode === "time") {
    arr.sort((a, b) => (b.created || 0) - (a.created || 0));
  }

  return arr.slice(0, 25);
}

function processChartData(procs, mode) {
  const rows = processRows(procs, mode).slice(0, 12);

  return rows.map((p) => {
    if (mode === "size") {
      return {
        name: (p.name || "?").slice(0, 12),
        value: (p.memory_rss || 0) / 1024 / 1024,
        raw: p,
      };
    }

    if (mode === "data") {
      return {
        name: (p.name || "?").slice(0, 12),
        value: ((p.io_read || 0) + (p.io_write || 0)) / 1024 / 1024,
        raw: p,
      };
    }

    return {
      name: (p.name || "?").slice(0, 12),
      value: p.created || 0,
      raw: p,
    };
  });
}

const SCREEN_IDS = { cpu: "S3", memory: "S4", disk: "S5", process: "S6" };

/* -------------------------- main panel -------------------------- */

export default function DrilldownPanel({ kind, snapshot, onClose }) {
  const [view, setView] = useState("size");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!snapshot) return null;

  const content = useMemo(() => {
    if (kind === "cpu") return <CpuView snapshot={snapshot} />;
    if (kind === "memory") return <MemoryView snapshot={snapshot} />;
    if (kind === "disk") return <DiskView snapshot={snapshot} />;
    if (kind === "process") {
      return <ProcessView snapshot={snapshot} view={view} setView={setView} />;
    }
    return null;
  }, [kind, snapshot, view]);

  return (
    <div className="drilldown" role="region" aria-label={title(kind)}>
      <div className="drilldown-header">
        <h2>
          {title(kind)}{" "}
          <span className="screen-id-badge">{SCREEN_IDS[kind] || "S1"}</span>
        </h2>
        <button
          className="close-btn"
          onClick={onClose}
          aria-label="Close drilldown"
        >
          ✕
        </button>
      </div>
      {content}
    </div>
  );
}

function title(kind) {
  return (
    {
      cpu: "CPU Drilldown",
      memory: "Memory Drilldown",
      disk: "Disk Drilldown",
      process: "Process Drilldown",
    }[kind] || "Drilldown"
  );
}

/* -------------------------- CPU view -------------------------- */

function CpuView({ snapshot }) {
  const cores = snapshot.cpu.per_core || [];

  return (
    <div className="drilldown-body">
      <div className="kv-grid">
        <KV label="Overall" value={fmtPct(snapshot.cpu.percent)} />
        <KV label="Cores" value={snapshot.cpu.count} />
        <KV
          label="Frequency"
          value={
            snapshot.cpu.freq_mhz ? `${snapshot.cpu.freq_mhz} MHz` : "—"
          }
        />
        <KV
          label="Load avg"
          value={snapshot.load ? snapshot.load.join(" / ") : "—"}
        />
      </div>

      <h3>Per-core utilisation (%)</h3>

      <div className="core-grid">
        {cores.map((c, i) => (
          <div key={i} className="core-cell">
            <div className="core-label">Core {i}</div>
            <div className="core-bar">
              <div
                className="core-fill"
                style={{ width: `${Math.min(100, c)}%` }}
              />
            </div>
            <div className="core-value">{Number(c).toFixed(1)}%</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------- Memory view -------------------------- */

function MemoryView({ snapshot }) {
  const m = snapshot.memory;
  const s = snapshot.swap;

  return (
    <div className="drilldown-body">
      <div className="kv-grid">
        <KV label="Used" value={fmtBytes(m.used)} />
        <KV label="Available" value={fmtBytes(m.available)} />
        <KV label="Total" value={fmtBytes(m.total)} />
        <KV label="Percent" value={fmtPct(m.percent)} />
        <KV label="Swap used" value={fmtBytes(s.used)} />
        <KV label="Swap total" value={fmtBytes(s.total)} />
      </div>

      <div className="bar-line">
        <div className="bar-fill" style={{ width: `${m.percent}%` }} />
      </div>

      <p className="hint">RAM usage — used vs available vs total above.</p>
    </div>
  );
}

/* -------------------------- Disk view -------------------------- */

function DiskView({ snapshot }) {
  const d = snapshot.disk;

  return (
    <div className="drilldown-body">
      <div className="kv-grid">
        <KV label="Used" value={fmtBytes(d.used)} />
        <KV label="Total" value={fmtBytes(d.total)} />
        <KV label="Percent" value={fmtPct(d.percent)} />
        <KV label="Read rate" value={fmtRate(d.read_bps)} />
        <KV label="Write rate" value={fmtRate(d.write_bps)} />
      </div>

      <div className="bar-line">
        <div className="bar-fill" style={{ width: `${d.percent}%` }} />
      </div>

      <h3>Partitions</h3>

      <table className="mini-table">
        <thead>
          <tr>
            <th>Mount</th>
            <th>Type</th>
            <th>Used</th>
            <th>Total</th>
            <th>%</th>
          </tr>
        </thead>

        <tbody>
          {(d.partitions || []).map((p) => (
            <tr key={p.mountpoint}>
              <td className="mono">{p.mountpoint}</td>
              <td>{p.fstype}</td>
              <td className="mono">{fmtBytes(p.used)}</td>
              <td className="mono">{fmtBytes(p.total)}</td>
              <td className="mono">{fmtPct(p.percent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------- Process view -------------------------- */

function ProcessView({ snapshot, view, setView }) {
  const procs = snapshot.processes_all || [];

  const rows = useMemo(() => processRows(procs, view), [procs, view]);
  const chart = useMemo(() => processChartData(procs, view), [procs, view]);

  const yUnit = view === "size" ? "MB" : view === "data" ? "MB" : "";

  const yFmt = (v) => {
    if (view === "time") {
      return new Date(v * 1000).toLocaleTimeString();
    }
    return `${Number(v).toFixed(1)}${yUnit}`;
  };

  return (
    <div className="drilldown-body">
      <div className="dropdown-row">
        <label>View mode:</label>

        <select value={view} onChange={(e) => setView(e.target.value)}>
          <option value="size">Size (MB) — RSS memory</option>
          <option value="data">Data — total I/O (read + write)</option>
          <option value="time">Time — process start time</option>
        </select>
      </div>

      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={chart}
          margin={{ top: 10, right: 10, left: 0, bottom: 30 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />

          <XAxis
            dataKey="name"
            tick={{ fill: "var(--chart-tick)", fontSize: 10 }}
            angle={-25}
            textAnchor="end"
            interval={0}
          />

          <YAxis
            tick={{ fill: "var(--chart-tick)", fontSize: 10 }}
            tickFormatter={yFmt}
          />

          <Tooltip
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              borderRadius: 8,
              color: "var(--text)",
            }}
            formatter={(v) => [yFmt(v), "Value"]}
          />

          <Bar dataKey="value" fill="var(--accent)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>

      <table className="mini-table">
        <thead>
          <tr>
            <th>PID</th>
            <th>Name</th>

            {view === "size" && (
              <>
                <th>RSS</th>
                <th>Mem %</th>
              </>
            )}

            {view === "data" && (
              <>
                <th>Read</th>
                <th>Write</th>
              </>
            )}

            {view === "time" && (
              <>
                <th>Started</th>
                <th>Threads</th>
              </>
            )}
          </tr>
        </thead>

        <tbody>
          {rows.map((p) => (
            <tr key={p.pid}>
              <td className="mono">{p.pid}</td>
              <td title={p.cmdline}>{p.name}</td>

              {view === "size" && (
                <>
                  <td className="mono">{fmtBytes(p.memory_rss)}</td>
                  <td className="mono">{p.memory}</td>
                </>
              )}

              {view === "data" && (
                <>
                  <td className="mono">{fmtBytes(p.io_read)}</td>
                  <td className="mono">{fmtBytes(p.io_write)}</td>
                </>
              )}

              {view === "time" && (
                <>
                  <td className="mono">{fmtDateTime(p.created)}</td>
                  <td className="mono">{p.threads}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------- small component -------------------------- */

function KV({ label, value }) {
  return (
    <div className="kv">
      <div className="kv-label">{label}</div>
      <div className="kv-value">{value}</div>
    </div>
  );
}