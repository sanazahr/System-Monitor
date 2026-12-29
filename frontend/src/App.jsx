import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useSystemStats } from "./hooks/useSystemStats";
import StatCard from "./components/StatCard";
import LiveChart from "./components/LiveChart";
import ProcessTable from "./components/ProcessTable";
import DrilldownPanel from "./components/DrilldownPanel";
import HistoryPanel from "./components/HistoryPanel";
import AlertsPanel from "./components/AlertsPanel";
import ThemeSwitcher from "./components/ThemeSwitcher";
import SmartInsights from "./components/SmartInsights";
import HelpModal from "./components/HelpModal";
import { fmtBytes, fmtRate, fmtPct, fmtUptime } from "./components/format";

const THEMES = ["dark", "light", "midnight", "forest", "sunset"];

export default function App() {
  const { snapshot, history, loading } = useSystemStats();
  const [drill, setDrill] = useState(null); // "cpu" | "memory" | "disk" | "process" | null
  const [tab, setTab] = useState("overview"); // "overview" | "history" | "insights"
  const [procTab, setProcTab] = useState("cpu");
  const [helpOpen, setHelpOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [guideOpen, setGuideOpen] = useState(true);

  const notify = useCallback((type, text) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, type, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  useEffect(() => {
    if (drill === "process") setProcTab("cpu");
  }, [drill]);

  // Keyboard shortcuts (GOMS/KLM optimization + Esc behavior)
  useEffect(() => {
    const onKey = (e) => {
      if (e.target && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;

      if (e.key === "Escape") {
        if (helpOpen) {
          setHelpOpen(false);
        } else if (drill) {
          setDrill(null);
        } else if (tab === "insights" || tab === "history") {
          setTab("overview");
        }
        return;
      }

      if (e.key === "1") setTab("overview");
      else if (e.key === "2") setTab("history");
      else if (e.key === "3") setTab("insights");
      else if (e.key.toLowerCase() === "c") setDrill("cpu");
      else if (e.key.toLowerCase() === "m") setDrill("memory");
      else if (e.key.toLowerCase() === "d") setDrill("disk");
      else if (e.key.toLowerCase() === "p") setDrill("process");
      else if (e.key.toLowerCase() === "t") {
        const cur = document.documentElement.getAttribute("data-theme") || "dark";
        const next = THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length];
        document.documentElement.setAttribute("data-theme", next);
        localStorage.setItem("sm-theme", next);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helpOpen, drill, tab]);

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
          <h1>
            System Monitor <span className="screen-id-badge">S1</span>
          </h1>
          <p className="subtitle">
            {snapshot.system} · Uptime {fmtUptime(snapshot.uptime)} · {snapshot.process_count} processes
          </p>
        </div>
        <div className="topbar-right">
          <button
            className="help-btn"
            onClick={() => setHelpOpen(true)}
            aria-label="Open help and site map"
          >
            ❔ Help
          </button>
          <ThemeSwitcher />
          <nav className="tabs" role="tablist" aria-label="Main navigation">
            <button
              role="tab"
              aria-selected={tab === "overview"}
              className={tab === "overview" ? "active" : ""}
              onClick={() => setTab("overview")}
              title="Shortcut: 1"
            >
              Overview
            </button>
            <button
              role="tab"
              aria-selected={tab === "history"}
              className={tab === "history" ? "active" : ""}
              onClick={() => setTab("history")}
              title="Shortcut: 2"
            >
              History ({history.length})
            </button>
            <button
              role="tab"
              aria-selected={tab === "insights"}
              className={tab === "insights" ? "active" : ""}
              onClick={() => setTab("insights")}
              title="Shortcut: 3"
            >
              Smart Insights
            </button>
          </nav>
        </div>
      </header>

      {/* Beginner Guide Banner (Overview only) */}
      {tab === "overview" && guideOpen && (
        <section className="beginner-guide" aria-label="How to use this dashboard">
          <div className="guide-header">
            <div>
              <h3>👋 New here? What this dashboard does</h3>
              <p className="guide-intro">
                This is a live monitor for your computer. It reads real-time CPU, Memory, Disk,
                Network, and Process data from the operating system and updates automatically every second.
                Use it to spot high usage, inspect processes, pause or stop apps, and predict when disk or
                memory will run out.
              </p>
            </div>
            <button
              className="close-btn"
              aria-label="Hide guide"
              onClick={() => setGuideOpen(false)}
              title="Hide this guide"
            >
              ✕
            </button>
          </div>

          <div className="guide-steps">
            <div className="guide-card">
              <h4>1. Overview Cards (S1)</h4>
              <p>
                Top cards show <b>CPU %</b>, <b>Memory %</b>, <b>Disk %</b>, and <b>Processes</b> count.
                Click any card (or press <kbd>C</kbd>, <kbd>M</kbd>, <kbd>D</kbd>, <kbd>P</kbd>) to open
                its detailed drilldown (<b>S3–S6</b>).
              </p>
            </div>

            <div className="guide-card">
              <h4>2. Top Processes Table (S7)</h4>
              <p>
                Click column headers to sort. Switch <b>By CPU</b> / <b>By Memory</b>. Use{" "}
                <b>Pause</b> to suspend or <b>Kill</b> to stop a process — you will always see a
                confirmation dialog first.
              </p>
            </div>

            <div className="guide-card">
              <h4>3. History (S2)</h4>
              <p>
                View up to 30 minutes of past readings. Choose a metric from the dropdown or tick{" "}
                <b>Show all series</b> to compare CPU, Memory, Swap, Disk, I/O, and Network together.
              </p>
            </div>

            <div className="guide-card">
              <h4>4. Smart Insights (S8)</h4>
              <p>
                Three learning tools:
                <br />
                • <b>Baseline & Anomalies</b> — flags unusual usage vs. your normal hourly pattern.
                <br />
                • <b>Memory Leaks</b> — finds processes whose memory keeps growing steadily.
                <br />
                • <b>Forecast</b> — predicts when Disk or Memory will reach 100%.
              </p>
            </div>
          </div>

          <div className="guide-footer">
            <span className="hint">
              Tip: Press <kbd>Esc</kbd> to close any drilldown, <kbd>T</kbd> to cycle themes, or click{" "}
              <b>❔ Help</b> anytime for the full site map and shortcuts.
            </span>
            <button className="close-btn guide-ok" onClick={() => setGuideOpen(false)}>
              Got it — hide guide
            </button>
          </div>
        </section>
      )}

      {tab === "overview" && !guideOpen && (
        <div style={{ marginBottom: 16 }}>
          <button
            className="help-btn"
            onClick={() => setGuideOpen(true)}
            aria-label="Show beginner guide"
          >
            ℹ Show quick guide
          </button>
        </div>
      )}

      {tab === "overview" && (
        <>
          <section className="cards">
            <StatCard
              title="CPU"
              value={fmtPct(snapshot.cpu.percent)}
              sub={`${snapshot.cpu.count} cores${snapshot.cpu.freq_mhz ? ` · ${snapshot.cpu.freq_mhz} MHz` : ""}`}
              accent="var(--accent)"
              onClick={() => setDrill("cpu")}
              active={drill === "cpu"}
            />
            <StatCard
              title="Memory"
              value={fmtPct(snapshot.memory.percent)}
              sub={`${fmtBytes(snapshot.memory.used)} / ${fmtBytes(snapshot.memory.total)}`}
              accent="var(--accent-2)"
              onClick={() => setDrill("memory")}
              active={drill === "memory"}
            />
            <StatCard
              title="Disk"
              value={fmtPct(snapshot.disk.percent)}
              sub={`${fmtBytes(snapshot.disk.used)} / ${fmtBytes(snapshot.disk.total)}`}
              accent="var(--warn)"
              onClick={() => setDrill("disk")}
              active={drill === "disk"}
            />
            <StatCard
              title="Processes"
              value={snapshot.process_count}
              sub={`${snapshot.processes_cpu?.length || 0} shown top`}
              accent="var(--ok)"
              onClick={() => setDrill("process")}
              active={drill === "process"}
            />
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

          <section className="alerts-row">
            <AlertsPanel snapshot={snapshot} />
          </section>

          <section className="processes-section">
            <div className="section-header">
              <h2>
                Top Processes <span className="screen-id-badge">S7</span>
              </h2>
              <div className="proc-tabs">
                <button className={procTab === "cpu" ? "active" : ""} onClick={() => setProcTab("cpu")}>
                  By CPU
                </button>
                <button className={procTab === "memory" ? "active" : ""} onClick={() => setProcTab("memory")}>
                  By Memory
                </button>
              </div>
            </div>
            <ProcessTable
              processes={procTab === "cpu" ? snapshot.processes_cpu : snapshot.processes_memory}
              onKill={() => {}}
              onNotify={notify}
              screenId="S7"
            />
          </section>
        </>
      )}

      {tab === "history" && (
        <section className="history-section">
          <div className="section-header">
            <h2>
              History <span className="screen-id-badge">S2</span>
            </h2>
          </div>
          <HistoryPanel history={history} />
        </section>
      )}

      {tab === "insights" && <SmartInsights />}

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === "ok" ? "✓" : t.type === "err" ? "✕" : "!"} {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}