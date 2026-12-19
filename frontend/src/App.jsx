import React, { useState, useMemo, useEffect } from "react";
import { useSystemStats } from "./hooks/useSystemStats";
import StatCard from "./components/StatCard";
import LiveChart from "./components/LiveChart";
import ProcessTable from "./components/ProcessTable";
import DrilldownPanel from "./components/DrilldownPanel";
import HistoryPanel from "./components/HistoryPanel";
import AlertsPanel from "./components/AlertsPanel";
import ThemeSwitcher from "./components/ThemeSwitcher";
import SmartInsights from "./components/SmartInsights";
import { fmtBytes, fmtRate, fmtPct, fmtUptime } from "./components/format";

export default function App() {
  const { snapshot, history, loading } = useSystemStats();
  const [drill, setDrill] = useState(null);
  const [tab, setTab] = useState("overview");
  const [procTab, setProcTab] = useState("cpu");

  useEffect(() => {
    if (drill === "process") setProcTab("cpu");
  }, [drill]);

  const recentHistory = useMemo(() => history.slice(-120), [history]);

  if (loading || !snapshot) {
    return (
      <div className="app loading-screen">
        <div className="spinner" />
        <p>Connecting to system monitor…</p>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>System Monitor</h1>
          <p className="subtitle">
            {snapshot.system} · Uptime {fmtUptime(snapshot.uptime)} · {snapshot.process_count} processes
          </p>
        </div>
        <div className="topbar-right">
          <ThemeSwitcher />
          <nav className="tabs">
            <button className={tab === "overview" ? "active" : ""} onClick={() => setTab("overview")}>Overview</button>
            <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>History ({history.length})</button>
            <button className={tab === "insights" ? "active" : ""} onClick={() => setTab("insights")}>Smart Insights</button>
          </nav>
        </div>
      </header>

      {tab === "overview" && (
        <>
          <section className="cards">
            <StatCard title="CPU" value={fmtPct(snapshot.cpu.percent)}
              sub={`${snapshot.cpu.count} cores${snapshot.cpu.freq_mhz ? ` · ${snapshot.cpu.freq_mhz} MHz` : ""}`}
              accent="var(--accent)" onClick={() => setDrill("cpu")} active={drill === "cpu"} />
            <StatCard title="Memory" value={fmtPct(snapshot.memory.percent)}
              sub={`${fmtBytes(snapshot.memory.used)} / ${fmtBytes(snapshot.memory.total)}`}
              accent="var(--accent-2)" onClick={() => setDrill("memory")} active={drill === "memory"} />
            <StatCard title="Disk" value={fmtPct(snapshot.disk.percent)}
              sub={`${fmtBytes(snapshot.disk.used)} / ${fmtBytes(snapshot.disk.total)}`}
              accent="var(--warn)" onClick={() => setDrill("disk")} active={drill === "disk"} />
            <StatCard title="Processes" value={snapshot.process_count}
              sub={`${snapshot.processes_cpu?.length || 0} shown top`}
              accent="var(--ok)" onClick={() => setDrill("process")} active={drill === "process"} />
          </section>

          {drill && (
            <section className="drill-section">
              <DrilldownPanel kind={drill} snapshot={snapshot} onClose={() => setDrill(null)} />
            </section>
          )}

          <section className="charts-row">
            <LiveChart data={recentHistory} dataKey="cpu" color="var(--accent)" label="CPU %" />
            <LiveChart data={recentHistory} dataKey="memory" color="var(--accent-2)" label="Memory %" />
          </section>

          <section className="charts-row">
            <LiveChart data={recentHistory} dataKey="disk" color="var(--warn)" label="Disk %" />
            <div className="chart-wrap">
              <div className="chart-header">
                <span className="chart-dot" style={{ background: "var(--ok)" }} />
                <span className="chart-label">Network</span>
              </div>
              <div className="net-stats">
                <div>↓ {fmtRate(snapshot.network.recv_bps)}</div>
                <div>↑ {fmtRate(snapshot.network.sent_bps)}</div>
              </div>
              <div className="net-totals">
                Total recv: {fmtBytes(snapshot.network.recv_total)} · Total sent: {fmtBytes(snapshot.network.sent_total)}
              </div>
            </div>
          </section>

          <section className="alerts-row"><AlertsPanel snapshot={snapshot} /></section>

          <section className="processes-section">
            <div className="section-header">
              <h2>Top Processes</h2>
              <div className="proc-tabs">
                <button className={procTab === "cpu" ? "active" : ""} onClick={() => setProcTab("cpu")}>By CPU</button>
                <button className={procTab === "memory" ? "active" : ""} onClick={() => setProcTab("memory")}>By Memory</button>
              </div>
            </div>
            <ProcessTable processes={procTab === "cpu" ? snapshot.processes_cpu : snapshot.processes_memory} onKill={() => {}} />
          </section>
        </>
      )}

      {tab === "history" && (
        <section className="history-section"><HistoryPanel history={history} /></section>
      )}

      {tab === "insights" && <SmartInsights />}
    </div>
  );
}