"""
main.py - FastAPI server.

  GET  /api/stats                       one snapshot
  GET  /api/history?limit=N             history
  GET  /api/processes                   full process list
  POST /api/processes/{pid}/kill        terminate process
  POST /api/processes/{pid}/pause       suspend process
  POST /api/processes/{pid}/resume      resume process
  GET  /api/insights/baseline           baseline stats + confidence
  GET  /api/insights/anomalies          unusual readings
  GET  /api/insights/series             actual vs normal band series
  GET  /api/insights/leaks              suspected memory leaks
  GET  /api/insights/forecast           disk/memory ETA
  WS   /ws                              live snapshot every second
"""
import asyncio
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import monitor
import insights

INTERVAL = 1.0
SAMPLE_EVERY = 5          # seconds between per-process memory samples
PRUNE_EVERY = 300         # prune DB every 5 minutes
clients: set[WebSocket] = set()
latest: dict = {}


async def sampler():
    global latest
    last_sample = 0.0
    last_prune = 0.0
    while True:
        latest = await asyncio.to_thread(monitor.get_snapshot)
        monitor.record_history(latest)

        now = time.time()
        if now - last_sample >= SAMPLE_EVERY:
            await asyncio.to_thread(insights.record_process_samples)
            last_sample = now
        if now - last_prune >= PRUNE_EVERY:
            await asyncio.to_thread(insights.prune_old_samples)
            last_prune = now

        for ws in list(clients):
            try:
                await ws.send_json(latest)
            except Exception:
                clients.discard(ws)
        await asyncio.sleep(INTERVAL)


@asynccontextmanager
async def lifespan(app: FastAPI):
    insights.init_db()
    task = asyncio.create_task(sampler())
    yield
    task.cancel()


app = FastAPI(title="System Monitor Dashboard", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/stats")
async def stats():
    return latest or await asyncio.to_thread(monitor.get_snapshot)


@app.get("/api/history")
async def get_history(limit: int = Query(default=0, ge=0)):
    data = list(monitor.history)
    if limit > 0:
        data = data[-limit:]
    return data


@app.get("/api/processes")
async def get_all_processes():
    snap = latest or await asyncio.to_thread(monitor.get_snapshot)
    return {"processes": snap.get("processes_all", [])}


@app.post("/api/processes/{pid}/kill")
async def kill(pid: int):
    ok, message = await asyncio.to_thread(monitor.kill_process, pid)
    if not ok:
        raise HTTPException(status_code=400, detail=message)
    return {"ok": True, "message": message}


@app.post("/api/processes/{pid}/pause")
async def pause(pid: int):
    ok, message = await asyncio.to_thread(monitor.set_paused, pid, True)
    if not ok:
        raise HTTPException(status_code=400, detail=message)
    return {"ok": True, "message": message}


@app.post("/api/processes/{pid}/resume")
async def resume(pid: int):
    ok, message = await asyncio.to_thread(monitor.set_paused, pid, False)
    if not ok:
        raise HTTPException(status_code=400, detail=message)
    return {"ok": True, "message": message}


@app.get("/api/insights/baseline")
async def insights_baseline():
    return await asyncio.to_thread(insights.compute_baseline, list(monitor.history))


@app.get("/api/insights/anomalies")
async def insights_anomalies():
    hist = list(monitor.history)
    return await asyncio.to_thread(insights.detect_anomalies, hist)


@app.get("/api/insights/series")
async def insights_series(metric: str = Query(default="cpu")):
    hist = list(monitor.history)
    return await asyncio.to_thread(insights.baseline_series, hist, metric)


@app.get("/api/insights/leaks")
async def insights_leaks():
    return await asyncio.to_thread(insights.detect_leaks)


@app.get("/api/insights/forecast")
async def insights_forecast():
    hist = list(monitor.history)
    disk_total = latest.get("disk", {}).get("total") if latest else None
    mem_total = latest.get("memory", {}).get("total") if latest else None
    disk = await asyncio.to_thread(insights.forecast_metric, hist, "disk", disk_total)
    memory = await asyncio.to_thread(insights.forecast_metric, hist, "memory", mem_total)
    return {"generated_at": time.time(), "disk": disk, "memory": memory}


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    clients.add(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        clients.discard(ws)


dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")