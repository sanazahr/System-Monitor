"""
insights.py - Learning-based analytics layer.

Uses only Python stdlib (sqlite3, math, time, statistics) + psutil.
Stores per-process memory samples in SQLite for leak detection and
computes hour-of-day baselines for anomaly detection.

Tables:
  proc_samples(ts, pid, name, created, rss)  - pruned to last 24h
  baseline_cache(metric, hour, weekend, mean, std, n) - optional cache
"""
import math
import os
import sqlite3
import threading
import time
from collections import defaultdict

import psutil

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
DB_PATH = os.path.join(DATA_DIR, "insights.db")
RETENTION_SECONDS = 24 * 3600          # keep 24h of process samples
LEAK_THRESHOLD_MB_PER_HOUR = 100.0     # default threshold
LEAK_MIN_DURATION_SECONDS = 30 * 60    # at least 30 min of data
LEAK_MIN_SAMPLES = 10

_db_lock = threading.Lock()


def _connect():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=5)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create tables and indexes if not present."""
    with _db_lock:
        conn = _connect()
        try:
            conn.executescript("""
                CREATE TABLE IF NOT EXISTS proc_samples (
                    ts REAL NOT NULL,
                    pid INTEGER NOT NULL,
                    name TEXT NOT NULL,
                    created REAL NOT NULL,
                    rss INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_proc_samples_pid
                    ON proc_samples(pid, created, ts);
                CREATE INDEX IF NOT EXISTS idx_proc_samples_ts
                    ON proc_samples(ts);
            """)
            conn.commit()
        finally:
            conn.close()


def record_process_samples():
    """Sample RSS for every accessible process and store it.
    Called every few seconds from the sampler loop."""
    now = time.time()
    rows = []
    try:
        for p in psutil.process_iter(["pid", "name", "create_time", "memory_info"]):
            try:
                info = p.info
                mi = info.get("memory_info")
                if not mi or not info.get("name"):
                    continue
                rows.append((
                    now,
                    int(info["pid"]),
                    str(info["name"]),
                    float(info["create_time"] or 0),
                    int(mi.rss),
                ))
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                continue
    except Exception:
        return
    if not rows:
        return
    with _db_lock:
        conn = _connect()
        try:
            conn.executemany(
                "INSERT INTO proc_samples(ts, pid, name, created, rss) VALUES (?,?,?,?,?)",
                rows,
            )
            conn.commit()
        finally:
            conn.close()


def prune_old_samples():
    """Delete samples older than retention window."""
    cutoff = time.time() - RETENTION_SECONDS
    with _db_lock:
        conn = _connect()
        try:
            conn.execute("DELETE FROM proc_samples WHERE ts < ?", (cutoff,))
            conn.commit()
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# FEATURE 1: PERSONAL BASELINE + UNUSUAL-ACTIVITY ALERTS
# ---------------------------------------------------------------------------

def _bucket_key(ts, metric):
    """Hour-of-day bucket (0-23) and weekday vs weekend flag."""
    lt = time.localtime(ts)
    return (metric, lt.tm_hour, 1 if lt.tm_wday >= 5 else 0)


def compute_baseline(history, now=None):
    """From history list (dicts with ts, cpu, memory, disk, swap),
    compute mean/std per (metric, hour, weekend) bucket.
    Returns dict with 'buckets' and 'confidence'."""
    now = now or time.time()
    buckets = defaultdict(list)
    for point in history:
        ts = point.get("ts")
        if not ts:
            continue
        for metric in ("cpu", "memory", "disk", "swap"):
            val = point.get(metric)
            if val is None:
                continue
            key = _bucket_key(ts, metric)
            buckets[key].append(float(val))

    stats = {}
    for key, values in buckets.items():
        n = len(values)
        if n == 0:
            continue
        mean = sum(values) / n
        if n > 1:
            var = sum((v - mean) ** 2 for v in values) / (n - 1)
            std = math.sqrt(var)
        else:
            std = 0.0
        stats[key] = {"mean": round(mean, 2), "std": round(std, 2), "n": n}

    total_points = len(history)
    # Confidence based on days spanned (capped at 7 days = 100%)
    if total_points >= 2:
        span_seconds = max(0.0, history[-1]["ts"] - history[0]["ts"])
    else:
        span_seconds = 0.0
    days = span_seconds / 86400.0
    confidence_pct = int(min(100, (days / 7.0) * 100))
    learning = total_points >= 86400  # 24h at 1Hz

    return {
        "generated_at": now,
        "points": total_points,
        "days_of_data": round(days, 2),
        "confidence_pct": confidence_pct,
        "learning_complete": learning,
        "buckets": [
            {
                "metric": k[0],
                "hour": k[1],
                "weekend": bool(k[2]),
                "mean": v["mean"],
                "std": v["std"],
                "n": v["n"],
            }
            for k, v in stats.items()
        ],
    }


def detect_anomalies(history, baseline=None, now=None, z_threshold=2.0):
    """Flag points where value > mean + z_threshold * std for that bucket.
    Returns list of anomaly dicts sorted by time descending (latest first)."""
    now = now or time.time()
    baseline = baseline or compute_baseline(history, now)
    stat_map = {}
    for b in baseline["buckets"]:
        stat_map[(b["metric"], b["hour"], int(b["weekend"]))] = b

    anomalies = []
    for point in history:
        ts = point.get("ts")
        if not ts:
            continue
        for metric in ("cpu", "memory", "disk", "swap"):
            val = point.get(metric)
            if val is None:
                continue
            key = _bucket_key(ts, metric)
            b = stat_map.get(key)
            if not b or b["n"] < 5 or b["std"] == 0:
                continue
            z = (float(val) - b["mean"]) / b["std"]
            if z > z_threshold:
                severity = "high" if z > 3.0 else "medium" if z > 2.5 else "low"
                anomalies.append({
                    "ts": ts,
                    "metric": metric,
                    "actual": round(float(val), 2),
                    "normal_mean": b["mean"],
                    "normal_std": b["std"],
                    "z_score": round(z, 2),
                    "severity": severity,
                })
    anomalies.sort(key=lambda x: x["ts"], reverse=True)
    return anomalies[:50]


def baseline_series(history, metric="cpu", hours=24, now=None):
    """Return per-point series of actual value vs normal band (mean +/- 1 std)
    for the last `hours` hours, for charting."""
    now = now or time.time()
    cutoff = now - hours * 3600
    baseline = compute_baseline(history, now)
    stat_map = {}
    for b in baseline["buckets"]:
        stat_map[(b["metric"], b["hour"], int(b["weekend"]))] = b

    series = []
    for point in history:
        ts = point.get("ts")
        if not ts or ts < cutoff:
            continue
        val = point.get(metric)
        if val is None:
            continue
        b = stat_map.get(_bucket_key(ts, metric))
        series.append({
            "ts": ts,
            "actual": round(float(val), 2),
            "mean": b["mean"] if b else None,
            "band_low": round(b["mean"] - b["std"], 2) if b else None,
            "band_high": round(b["mean"] + b["std"], 2) if b else None,
        })
    return series


# ---------------------------------------------------------------------------
# FEATURE 2: MEMORY LEAK DETECTOR
# ---------------------------------------------------------------------------

def _linear_slope(xs, ys):
    """Least-squares slope for y = a + b*x. Returns (slope, intercept, r2)."""
    n = len(xs)
    if n < 2:
        return 0.0, 0.0, 0.0
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    num = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
    den = sum((x - mean_x) ** 2 for x in xs)
    if den == 0:
        return 0.0, mean_y, 0.0
    slope = num / den
    intercept = mean_y - slope * mean_x
    ss_tot = sum((y - mean_y) ** 2 for y in ys)
    ss_res = sum((y - (slope * x + intercept)) ** 2 for x, y in zip(xs, ys))
    r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 0 else 1.0
    return slope, intercept, r2


def detect_leaks(threshold_mb_per_hour=LEAK_THRESHOLD_MB_PER_HOUR, now=None):
    """Analyse proc_samples table for steadily growing processes."""
    now = now or time.time()
    cutoff = now - RETENTION_SECONDS
    with _db_lock:
        conn = _connect()
        try:
            rows = conn.execute(
                "SELECT pid, name, created, ts, rss FROM proc_samples "
                "WHERE ts >= ? ORDER BY pid, ts",
                (cutoff,),
            ).fetchall()
        finally:
            conn.close()

    by_key = defaultdict(list)
    for r in rows:
        by_key[(r["pid"], r["name"], r["created"])].append((r["ts"], r["rss"]))

    suspects = []
    for (pid, name, created), samples in by_key.items():
        if len(samples) < LEAK_MIN_SAMPLES:
            continue
        duration = samples[-1][0] - samples[0][0]
        if duration < LEAK_MIN_DURATION_SECONDS:
            continue
        xs = [s[0] - samples[0][0] for s in samples]
        ys = [s[1] / (1024 * 1024) for s in samples]  # MB
        slope_mb_per_sec, intercept, r2 = _linear_slope(xs, ys)
        slope_mb_per_hour = slope_mb_per_sec * 3600.0
        if slope_mb_per_hour <= threshold_mb_per_hour:
            continue
        # "mostly non-decreasing" check: at least 70% of diffs >= 0
        diffs = [ys[i] - ys[i - 1] for i in range(1, len(ys))]
        non_dec = sum(1 for d in diffs if d >= 0)
        if diffs and (non_dec / len(diffs)) < 0.7:
            continue
        growth = ys[-1] - ys[0]
        if growth < 50:  # ignore tiny absolute growth
            continue

        if slope_mb_per_hour >= 300 or growth >= 500:
            risk = "High"
        elif slope_mb_per_hour >= 150 or growth >= 200:
            risk = "Medium"
        else:
            risk = "Low"

        # Sparkline: downsample samples to ~24 points
        step = max(1, len(samples) // 24)
        spark = [{"ts": samples[i][0], "rss_mb": round(ys[i], 2)}
                 for i in range(0, len(samples), step)]

        suspects.append({
            "pid": pid,
            "name": name,
            "created": created,
            "rss_start_mb": round(ys[0], 2),
            "rss_now_mb": round(ys[-1], 2),
            "growth_mb": round(growth, 2),
            "slope_mb_per_hour": round(slope_mb_per_hour, 1),
            "duration_minutes": round(duration / 60.0, 1),
            "r2": round(r2, 3),
            "risk": risk,
            "sparkline": spark,
        })

    suspects.sort(key=lambda x: x["slope_mb_per_hour"], reverse=True)
    return {"generated_at": now, "threshold_mb_per_hour": threshold_mb_per_hour, "suspects": suspects}


# ---------------------------------------------------------------------------
# FEATURE 3: PREDICTION ("WHEN WILL IT RUN OUT?")
# ---------------------------------------------------------------------------

def forecast_metric(history, metric, total_bytes, now=None, min_points=60):
    """Fit linear regression on percent over time; extrapolate to 100%.
    `total_bytes` is used to also compute GB/day."""
    now = now or time.time()
    pts = [(p["ts"], p.get(metric)) for p in history if p.get(metric) is not None]
    if len(pts) < min_points:
        return {
            "metric": metric,
            "status": "insufficient_data",
            "message": "Need more history (at least 1 minute of data).",
            "points": len(pts),
        }
    # Use last 6 hours max to reflect recent trend
    cutoff = now - 6 * 3600
    pts = [p for p in pts if p[0] >= cutoff]
    if len(pts) < min_points:
        pts = [(p["ts"], p.get(metric)) for p in history if p.get(metric) is not None][-min_points:]

    t0 = pts[0][0]
    xs = [p[0] - t0 for p in pts]
    ys = [float(p[1]) for p in pts]
    slope_per_sec, intercept, r2 = _linear_slope(xs, ys)
    slope_per_hour = slope_per_sec * 3600.0

    current_pct = ys[-1]
    if slope_per_hour <= 0.005:  # flat or decreasing
        return {
            "metric": metric,
            "status": "no_risk",
            "message": "Usage is flat or decreasing. No risk detected.",
            "current_pct": round(current_pct, 2),
            "slope_pct_per_hour": round(slope_per_hour, 4),
            "r2": round(r2, 3),
            "points": len(pts),
        }

    seconds_to_full = (100.0 - current_pct) / slope_per_sec
    if seconds_to_full <= 0:
        return {
            "metric": metric,
            "status": "full_now",
            "message": "Resource is already full.",
            "current_pct": round(current_pct, 2),
            "slope_pct_per_hour": round(slope_per_hour, 4),
            "r2": round(r2, 3),
            "points": len(pts),
        }

    eta_ts = now + seconds_to_full
    eta_days = seconds_to_full / 86400.0

    # Confidence based on R2 and number of points
    if r2 >= 0.7 and len(pts) >= 180:
        confidence = "High"
    elif r2 >= 0.4 and len(pts) >= 60:
        confidence = "Medium"
    else:
        confidence = "Low"

    # Build chart series: actual + forecast extension (next 10 points spaced)
    series = [{"ts": p[0], "actual": round(float(p[1]), 2), "forecast": None} for p in pts[-120:]]
    last_ts = series[-1]["ts"] if series else now
    last_val = current_pct
    # Extend forward: 10 points reaching 100% or 24h ahead, whichever first
    horizon_sec = min(seconds_to_full, 86400.0)
    steps = 10
    for i in range(1, steps + 1):
        t = last_ts + horizon_sec * i / steps
        v = last_val + slope_per_sec * (t - last_ts)
        series.append({"ts": t, "actual": None, "forecast": round(min(100.0, v), 2)})

    gb_per_day = None
    if total_bytes:
        pct_per_day = slope_per_hour * 24
        gb_per_day = round(total_bytes * (pct_per_day / 100.0) / (1024 ** 3), 3)

    return {
        "metric": metric,
        "status": "risk",
        "current_pct": round(current_pct, 2),
        "slope_pct_per_hour": round(slope_per_hour, 4),
        "r2": round(r2, 3),
        "confidence": confidence,
        "eta_ts": eta_ts,
        "eta_days": round(eta_days, 1),
        "gb_per_day": gb_per_day,
        "points": len(pts),
        "series": series,
        "message": (
            f"At the current rate, {metric} will be full in about "
            f"{round(eta_days, 1)} day(s)."
        ),
    }