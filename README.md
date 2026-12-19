# Web-Based System Monitor Dashboard (project_OS)

A browser-based mini version of `htop`. A Python (FastAPI + psutil) backend reads CPU, memory,
disk and process data from the operating system and pushes it every second over a WebSocket.
A React frontend shows live charts, a Top-10 process table, a Stop-process button and a
5-minute history graph.

## Project structure
```
project_OS/
├── README.md
├── run.sh                  # Linux/macOS: build + start everything
├── run.bat                 # Windows: build + start everything
├── backend/
│   ├── main.py             # FastAPI app: REST endpoints + WebSocket + sampler loop
│   ├── monitor.py          # psutil data collection, history buffer, kill logic
│   └── requirements.txt
└── frontend/
    ├── package.json
    ├── vite.config.js      # dev proxy to the backend
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── App.css
        ├── hooks/useSystemStats.js   # WebSocket client + polling fallback
        └── components/
            ├── StatCard.jsx
            ├── LiveChart.jsx
            ├── ProcessTable.jsx
            └── format.js
```

## Requirements
Python 3.9+ and Node.js 18+.

## Option A - one command (production mode)
```bash
cd project_OS
./run.sh          # Windows: run.bat
```
Open http://localhost:8000

## Option B - development mode (two terminals)
```bash
# Terminal 1 - backend
cd backend
python -m venv venv && source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Terminal 2 - frontend
cd frontend
npm install
npm run dev
```
Open http://localhost:5173

## API
| Method | Endpoint | Purpose |
|---|---|---|
| WS   | `/ws` | live snapshot every second |
| GET  | `/api/stats` | one snapshot (polling fallback) |
| GET  | `/api/history` | last 5 minutes of readings |
| POST | `/api/processes/{pid}/kill` | terminate a process (SIGTERM, then SIGKILL after 3 s) |

## OS concepts demonstrated
Process management (list, states, termination via signals), CPU utilisation, memory management
(RAM and swap), disk I/O rates, system calls, and the Linux `/proc` filesystem that psutil reads.

## Notes
- Stopping system-owned processes needs administrator/root rights; otherwise the dashboard shows "Permission denied".
- The server only listens on your own machine by default. Do not expose it to a network:
  anyone who can reach it can stop processes.
