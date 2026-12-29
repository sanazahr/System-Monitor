markdown
# Web-Based System Monitor Dashboard (project_OS)

A browser-based mini version of `htop`, enhanced with **CS 301 Intro to HCI** design standards.
A Python (**FastAPI + psutil**) backend reads CPU, memory, disk, network and process data from the
operating system, stores memory samples in **SQLite**, computes learning-based insights, and pushes
live data every second over a **WebSocket**. A React (**Vite + Recharts**) frontend shows live charts,
clickable drilldowns, a Top-10 process table with **Pause/Resume/Kill**, 30-minute history,
5 themes, and **Smart Insights** (Baseline & Anomalies, Memory Leak Detector, Forecast).

## Project structure
project_OS/
├── README.md
├── run.sh # Linux/macOS: build + start everything
├── run.bat # Windows: build + start everything
├── backend/
│ ├── main.py # FastAPI app: REST + WebSocket + sampler + insights routes
│ ├── monitor.py # psutil data collection, history buffer, kill/pause logic
│ ├── insights.py # SQLite samples, baseline, leaks, forecast
│ ├── requirements.txt
│ └── data/insights.db # auto-created at runtime
└── frontend/
├── package.json
├── vite.config.js # dev proxy to the backend
├── index.html
└── src/
├── main.jsx
├── App.jsx
├── App.css
├── theme.css # 5 CSS-variable themes
├── hci.css # HCI tokens, focus rings, modals, states, guide
├── hooks/useSystemStats.js # WebSocket client + polling fallback + pause/kill/resume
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

text

## Features
- **Overview (S1):** Clickable CPU / Memory / Disk / Processes cards, live 2-min charts, network panel, threshold alerts, sortable Top Processes table (By CPU / By Memory), dismissible beginner guide.
- **Drilldowns (S3–S6):** CPU per-core bars, Memory + Swap breakdown, Disk partitions + read/write rates, Process 3-mode dropdown (Size MB / Data I/O / Time).
- **Top Processes (S7):** Sortable table, Pause/Resume (Windows suspend / Linux SIGSTOP) and Kill (SIGTERM → 3s → SIGKILL) with designed confirmation dialogs and toast feedback.
- **History (S2):** Up to 30 minutes (1800 points at 1 Hz) across 6 series: CPU %, Memory %, Swap %, Disk %, Disk I/O (B/s), Network (B/s), plus "Show all series".
- **Smart Insights (S8):**
  - **S8A Baseline & Anomalies:** mean/std per hour-of-day (weekday vs weekend); flags z-score > 2; confidence badge and "still learning" state.
  - **S8B Memory Leak Detector:** per-process RSS sampled every 5s into SQLite (24h retention); linear regression slope > 100 MB/h, ≥30 min, mostly non-decreasing → Low/Medium/High risk with sparkline and Stop button.
  - **S8C Forecast:** linear regression on Disk & Memory usage; ETA to 100%, GB/day, R² confidence, dashed forecast line.
- **Themes:** Dark, Light, Midnight Blue, Forest Green, Sunset (CSS variables + `localStorage`).
- **HCI & Accessibility:** Screen ID badges S1–S8, Help & Design Guide modal, keyboard shortcuts (`1/2/3`, `C/M/D/P`, `T`, `Esc`), WCAG AA contrast, focus rings, ARIA roles, empty/loading/error states with retry.

## Requirements
Python 3.9+ and Node.js 18+.

## Option A - one command (production mode)
```bash
cd project_OS
./run.sh          # Windows: run.bat
Open http://localhost:8000

Option B - development mode (two terminals)
bash
# Terminal 1 - backend
cd backend
python -m venv venv && source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Terminal 2 - frontend
cd frontend
npm install
npm run dev
Open http://localhost:5173

# API
Method	Endpoint	Purpose
WS	/ws	live snapshot every second
GET	/api/stats	one snapshot (polling fallback)
GET	/api/history?limit=N	last 30 minutes of readings (up to 1800 points)
GET	/api/processes	full process list (drilldown)
POST	/api/processes/{pid}/kill	terminate a process (SIGTERM, then SIGKILL after 3 s)
POST	/api/processes/{pid}/pause	suspend process (Windows suspend / Linux SIGSTOP)
POST	/api/processes/{pid}/resume	resume process (Windows resume / Linux SIGCONT)
GET	/api/insights/baseline	hourly mean/std baseline & confidence
GET	/api/insights/anomalies	z-score > 2 anomalies
GET	/api/insights/series?metric=cpu	actual vs normal band series
GET	/api/insights/leaks	suspected memory leaks
GET	/api/insights/forecast	disk & memory ETA forecast with R² confidence
OS concepts demonstrated
Process management (list, states, termination via signals), CPU utilisation (overall + per-core + frequency),
memory management (RAM and swap, RSS, leak detection), disk I/O rates and partitions, network I/O rates,
system calls, the Linux /proc filesystem that psutil reads, and SQLite persistence with retention/pruning.

# HCI concepts demonstrated (CS 301)
Screen IDs S1–S8; conceptual model, site map, user flow, and navigation table (via top tabs and Help modal);
empty / loading / error states; error prevention (confirmation dialogs) and feedback (toasts); consistency via
CSS variables across 5 themes; low memory load via progressive disclosure; grouping (Smart Insights sub-tabs);
Fitts law (≥32px targets); GOMS/KLM optimization via keyboard shortcuts.

# Notes
Stopping or pausing system-owned processes needs administrator/root rights; otherwise the dashboard shows "Permission denied".

The server only listens on your own machine by default. Do not expose it to a network:
anyone who can reach it can stop processes.

