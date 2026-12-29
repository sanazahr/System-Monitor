import React, { useEffect } from "react";

export default function HelpModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2 id="help-modal-title">System Monitor — Help &amp; Design Guide</h2>
          <button
            className="close-btn"
            onClick={onClose}
            aria-label="Close help"
          >
            ✕
          </button>
        </div>

        <h3>1. Conceptual Model</h3>
        <p>
          <b>Objects:</b> CPU, Memory, Disk, Processes, Network, History Points,
          Anomalies, Leaks, Forecasts.
          <br />
          <b>Actions:</b> Click a resource card to drill down, pause/resume/kill
          a process, switch time-series metric, switch theme, inspect smart
          insights.
        </p>

        <h3>2. Site Map (Screens S1–S8)</h3>
        <ul>
          <li>
            <b>S1 — Overview Dashboard:</b> 4 clickable cards, live charts,
            alerts, top processes.
          </li>
          <li>
            <b>S2 — History Viewer:</b> 6-series historical charts (30 min).
          </li>
          <li>
            <b>S3 — CPU Drilldown:</b> per-core utilization bars &amp;
            frequency.
          </li>
          <li>
            <b>S4 — Memory Drilldown:</b> RAM + Swap breakdown.
          </li>
          <li>
            <b>S5 — Disk Drilldown:</b> read/write rates &amp; partitions.
          </li>
          <li>
            <b>S6 — Process Drilldown:</b> Size / Data I/O / Time dropdown
            views.
          </li>
          <li>
            <b>S7 — Top Processes Table:</b> sortable, Pause/Resume/Kill with
            confirmation.
          </li>
          <li>
            <b>S8 — Smart Insights:</b> Baseline &amp; Anomalies (S8A), Memory
            Leaks (S8B), Forecast (S8C).
          </li>
        </ul>

        <h3>3. Usability Goals</h3>
        <ul>
          <li>
            Clicking a stat card opens the correct drilldown in{" "}
            <b>≤ 1.5 s</b> for 90% of users.
          </li>
          <li>
            Pausing/killing a process takes <b>≤ 3 clicks</b> with clear
            confirmation.
          </li>
          <li>
            All text meets <b>WCAG AA contrast (≥ 4.5:1)</b> across all 5
            themes.
          </li>
        </ul>

        <h3>4. Keyboard Shortcuts (GOMS/KLM Optimized)</h3>
        <ul>
          <li>
            <kbd>1</kbd> – Overview &nbsp;|&nbsp; <kbd>2</kbd> – History
            &nbsp;|&nbsp; <kbd>3</kbd> – Smart Insights
          </li>
          <li>
            <kbd>C</kbd> CPU &nbsp;|&nbsp; <kbd>M</kbd> Memory &nbsp;|&nbsp;{" "}
            <kbd>D</kbd> Disk &nbsp;|&nbsp; <kbd>P</kbd> Processes
          </li>
          <li>
            <kbd>Esc</kbd> Close drilldown / modal &nbsp;|&nbsp; <kbd>T</kbd>{" "}
            Cycle theme
          </li>
        </ul>

        <h3>5. HCI Principles Demonstrated</h3>
        <ul>
          <li>
            <b>Feedback:</b> S7 toast notifications on pause/kill/resume.
          </li>
          <li>
            <b>Consistency:</b> S1–S8 share one dark/light palette and card
            style.
          </li>
          <li>
            <b>Error Prevention:</b> S7 &amp; S8B confirmation dialogs before
            Kill/Pause.
          </li>
          <li>
            <b>Low Memory Load:</b> S1 cards show only key numbers; detail on
            click.
          </li>
          <li>
            <b>Grouping:</b> S8 tabs separate Baseline (S8A), Leaks (S8B),
            Forecast (S8C).
          </li>
          <li>
            <b>Fitts&apos; Law:</b> S7 large 32px+ buttons and full-row click
            areas.
          </li>
        </ul>

        <h3>6. States Designed</h3>
        <ul>
          <li>
            <b>Empty states:</b> S3–S6 drilldowns, S7 process table, S8
            anomalies/leaks/forecast when no data.
          </li>
          <li>
            <b>Loading states:</b> S1, S8A/B/C spinners and skeleton messages.
          </li>
          <li>
            <b>Error states:</b> Retry buttons on S8A/B/C when backend fails.
          </li>
        </ul>
      </div>
    </div>
  );
}