# Web-Based System Monitor Dashboard (OS + HCI Project)

A browser-based system monitoring dashboard inspired by `htop` and designed following **CS 301 Intro to HCI** principles. A Python (**FastAPI + psutil**) backend samples OS metrics every second, persists per-process memory samples in **SQLite**, computes analytical insights, and pushes live data over **WebSockets** to a React (**Vite + Recharts**) frontend.

## Key Features

### 1. Live Overview Dashboard (`S1`)
- Clickable **CPU**, **Memory**, **Disk**, and **Processes** stat cards.
- Live 2-minute area charts for CPU, Memory, Disk, and Network throughput.
- Threshold-based **Active Alerts** (CPU/Memory/Disk/Swap warn & critical levels).
- Dismissible **Beginner Guide** banner so first-time users understand the dashboard immediately.

### 2. Drilldown Panels (`S3`–`S6`)
- **S3 — CPU Drilldown:** overall %, logical cores, frequency, load avg, and per-core utilization bars.
- **S4 — Memory Drilldown:** Used, Available, Total, Percent, Swap Used, Swap Total + usage bar.
- **S5 — Disk Drilldown:** Used, Total, Percent, Read/Write rates (MB/s), and Partitions table.
- **S6 — Process Drilldown:** dropdown with 3 views:
  1. **Size (MB)** — RSS memory bar chart + table
  2. **Data** — total disk I/O (read + write)
  3. **Time** — process start time
- Press `Esc` or click `✕` to close any drilldown.

### 3. Top Processes Table (`S7`)
- Sortable columns: PID, Name, User, CPU %, Mem %, RSS, Threads, Started, Status.
- Toggle between **By CPU** and **By Memory**.
- **Pause / Resume** and **Kill** actions with a **designed confirmation dialog** (error prevention) and **toast notifications** (feedback).
- Protected PIDs (`<= 4`, own backend PID, parent PID) cannot be paused or killed.

### 4. History Viewer (`S2`)
- Stores up to 30 minutes (1800 points at 1 Hz).
- 6 selectable series: **CPU %**, **Memory %**, **Swap %**, **Disk %**, **Disk I/O (bytes/s)**, **Network (bytes/s)**.
- "Show all series" checkbox to compare all metrics on one chart.

### 5. Smart Insights (`S8`: `S8A`, `S8B`, `S8C`)
- **S8A — Personal Baseline & Anomalies:** learns mean & std per hour-of-day (weekday vs weekend); flags readings with `z-score > 2`; shows confidence badge and "still learning" state under 24h.
- **S8B — Memory Leak Detector:** records per-process RSS every 5s into SQLite (24h retention); fits linear regression; flags processes growing > 100 MB/hour for ≥ 30 min (Low/Medium/High risk) with sparkline and Stop button.
- **S8C — Forecast ("When Will It Run Out?"):** linear regression on Disk & Memory usage; shows ETA to 100%, GB/day rate, and R²-based confidence with dashed forecast line.
- Auto-refreshes every 45 seconds; graceful loading, empty, and error states with Retry buttons.

### 6. Theme Switcher & Accessibility
- **5 Themes:** Dark (default), Light, Midnight Blue, Forest Green, Sunset — implemented with CSS variables and persisted in `localStorage`.
- **HCI & Accessibility:** Screen ID badges (`S1`–`S8`), WCAG AA contrast (≥ 4.5:1), `:focus-visible` rings, ARIA roles (`tablist`, `dialog`, `status`), minimum 32px click targets (Fitts' law), keyboard shortcuts (`1/2/3`, `C/M/D/P`, `T`, `Esc`), and a **Help & Design Guide modal** (Site map, Conceptual Model, Usability Goals, HCI Principles).

## Project Structure
```
System_Monitor_OS _HCI/
├── README.md
├── run.sh                      # Linux/macOS: build + start everything
├── run.bat                     # Windows: build + start everything
├── backend/
│   ├── main.py                 # FastAPI app: REST + WebSocket + sampler + insights routes
│   ├── monitor.py              # psutil collection, history deque, kill/pause logic
│   ├── insights.py             # SQLite samples, baseline/anomalies, leak detector, forecast
│   ├── requirements.txt
│   └── data/insights.db        # auto-created at runtime
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── App.css
        ├── theme.css           # 5 CSS-variable themes
        ├── hci.css             # HCI design tokens, focus, modals, states, beginner guide
        ├── hooks/useSystemStats.js
        └── components/
            ├── StatCard.jsx
            ├── LiveChart.jsx
            ├── ProcessTable.jsx
            ├── DrilldownPanel.jsx
            ├── HistoryPanel.jsx
            ├── AlertsPanel.jsx
            ├── ThemeSwitcher.jsx
            ├── HelpModal.jsx
            ├── SmartInsights.jsx
            ├── BaselinePanel.jsx
            ├── LeakDetector.jsx
            ├── ForecastPanel.jsx
            └── format.js
```

## Requirements
- Python 3.9+
- Node.js 18+

## How to Run (Windows — PowerShell)
```bash
# 1. Build the frontend
cd frontend
npm install
npm run build

# 2. Setup & run the backend
cd ..\backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```
Open http://localhost:8000 in your browser (press Ctrl + F5 to hard refresh).

Dev mode option: Run uvicorn main:app --reload --port 8000 in backend and npm run dev in frontend; open http://localhost:5173 (Vite proxies /api and /ws to port 8000).

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| WS   | `/ws` | Live snapshot every 1 second |
| GET  | `/api/stats` | One snapshot (polling fallback) |
| GET  | `/api/history?limit=N` | Stored history (up to 30 min / 1800 points) |
| GET  | `/api/processes` | Full process list (drilldown) |
| POST | `/api/processes/{pid}/kill` | Terminate process (SIGTERM → 3s → SIGKILL) |
| POST | `/api/processes/{pid}/pause` | Suspend process (Windows suspend / Linux SIGSTOP) |
| POST | `/api/processes/{pid}/resume` | Resume process (Windows resume / Linux SIGCONT) |
| GET  | `/api/insights/baseline` | Hourly mean/std baseline & confidence |
| GET  | `/api/insights/anomalies` | z-score > 2 anomalies |
| GET  | `/api/insights/series?metric=cpu` | Actual vs normal band series |
| GET  | `/api/insights/leaks` | Suspected memory leaks |
| GET  | `/api/insights/forecast` | Disk & Memory ETA forecast with R² confidence |


## OS Concepts Demonstrated

- Process management (states: running, sleeping, zombie, stopped, paused; threads; start time)
- Signals & process control (`SIGTERM`, `SIGKILL`, `SIGSTOP`, `SIGCONT`; Windows `suspend`/`resume`)
- CPU utilisation (overall + per-core + frequency)
- Memory management (RAM, Swap, RSS, leak detection via linear regression)
- Disk I/O rates & partitions; Network I/O rates
- System calls & `/proc` filesystem (via psutil)
- SQLite persistence with retention/pruning


## HCI Concepts Demonstrated 

- Screen IDs S1–S8 across all views
- Conceptual model, site map, user flow, navigation table (via Help modal + top tabs)
- Empty / loading / error states on all data screens
- Error prevention (confirmation dialogs) + feedback (toasts)
- Consistency (CSS variable design system across 5 themes)
- Low memory load (progressive disclosure via cards → drilldowns)
- Grouping (Smart Insights sub-tabs), Fitts' law (≥32px targets)
- GOMS/KLM optimization via keyboard shortcuts




## Notes
- Stopping system-owned processes needs administrator/root rights; otherwise the dashboard shows "Permission denied".
- The server binds to 127.0.0.1 only by default for safety. Do not expose it to a network: 
anyone who can reach it can stop processes.