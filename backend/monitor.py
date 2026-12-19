"""
monitor.py - System data collection layer.
"""
import os
import platform
import time
from collections import deque

import psutil

CPU_COUNT = psutil.cpu_count(logical=True) or 1
HISTORY_SECONDS = 1800
history = deque(maxlen=HISTORY_SECONDS)

_last_io = {"time": time.time(), "counters": psutil.disk_io_counters()}
_last_net = {"time": time.time(), "counters": psutil.net_io_counters()}
_paused: set[int] = set()

psutil.cpu_percent(interval=None)
for _p in psutil.process_iter():
    try:
        _p.cpu_percent(interval=None)
    except (psutil.NoSuchProcess, psutil.AccessDenied):
        pass


def _disk_rates():
    global _last_io
    now = time.time()
    counters = psutil.disk_io_counters()
    prev = _last_io
    elapsed = max(now - prev["time"], 1e-6)
    if counters is None or prev["counters"] is None:
        read_bps = write_bps = 0.0
    else:
        read_bps = (counters.read_bytes - prev["counters"].read_bytes) / elapsed
        write_bps = (counters.write_bytes - prev["counters"].write_bytes) / elapsed
    _last_io = {"time": now, "counters": counters}
    return max(read_bps, 0.0), max(write_bps, 0.0)


def _net_rates():
    global _last_net
    now = time.time()
    counters = psutil.net_io_counters()
    prev = _last_net
    elapsed = max(now - prev["time"], 1e-6)
    if counters is None or prev["counters"] is None:
        sent_bps = recv_bps = 0.0
    else:
        sent_bps = (counters.bytes_sent - prev["counters"].bytes_sent) / elapsed
        recv_bps = (counters.bytes_recv - prev["counters"].bytes_recv) / elapsed
    _last_net = {"time": now, "counters": counters}
    return max(sent_bps, 0.0), max(recv_bps, 0.0)


def _enrich(p, info):
    try:
        with p.oneshot():
            status = info["status"]
            if info["pid"] in _paused:
                status = "paused"
            return {
                "pid": info["pid"],
                "name": info["name"] or "?",
                "user": info["username"] or "-",
                "cpu": round((info["cpu_percent"] or 0.0) / CPU_COUNT, 1),
                "memory": round(info["memory_percent"] or 0.0, 2),
                "memory_rss": info.get("memory_info").rss if info.get("memory_info") else 0,
                "status": status,
                "paused": info["pid"] in _paused,
                "threads": info.get("num_threads", 0),
                "created": info.get("create_time", 0),
                "cmdline": " ".join(info.get("cmdline") or []) or info["name"] or "?",
                "io_read": info.get("io_counters").read_bytes if info.get("io_counters") else 0,
                "io_write": info.get("io_counters").write_bytes if info.get("io_counters") else 0,
            }
    except (psutil.NoSuchProcess, psutil.AccessDenied):
        return None


def get_processes(limit=10, all_details=False):
    attrs = ["pid", "name", "username", "cpu_percent", "memory_percent",
             "status", "memory_info", "num_threads", "create_time",
             "cmdline", "io_counters"]
    procs = []
    for p in psutil.process_iter(attrs):
        info = p.info
        if info["pid"] == 0:
            continue
        enriched = _enrich(p, info)
        if enriched:
            procs.append(enriched)
    by_cpu = sorted(procs, key=lambda x: x["cpu"], reverse=True)[:limit]
    by_mem = sorted(procs, key=lambda x: x["memory"], reverse=True)[:limit]
    return by_cpu, by_mem, len(procs), procs


def get_disk_partitions():
    parts = []
    try:
        for part in psutil.disk_partitions(all=False):
            try:
                usage = psutil.disk_usage(part.mountpoint)
                parts.append({
                    "device": part.device,
                    "mountpoint": part.mountpoint,
                    "fstype": part.fstype,
                    "total": usage.total,
                    "used": usage.used,
                    "free": usage.free,
                    "percent": usage.percent,
                })
            except (PermissionError, OSError):
                continue
    except Exception:
        pass
    return parts


def get_sensors():
    try:
        temps = psutil.sensors_temperatures()
    except (AttributeError, OSError):
        return []
    out = []
    for name, entries in temps.items():
        for e in entries[:3]:
            out.append({"name": name, "label": e.label or name, "current": round(e.current, 1)})
    return out[:6]


def get_snapshot():
    mem = psutil.virtual_memory()
    swap = psutil.swap_memory()
    disk = psutil.disk_usage(os.path.abspath(os.sep))
    read_bps, write_bps = _disk_rates()
    net_sent, net_recv = _net_rates()
    by_cpu, by_mem, total, all_procs = get_processes(limit=10)
    try:
        load = [round(x, 2) for x in os.getloadavg()]
    except (AttributeError, OSError):
        load = None
    freq = psutil.cpu_freq()

    return {
        "ts": time.time(),
        "cpu": {
            "percent": psutil.cpu_percent(interval=None),
            "per_core": psutil.cpu_percent(interval=None, percpu=True),
            "count": CPU_COUNT,
            "freq_mhz": round(freq.current) if freq else None,
        },
        "memory": {
            "percent": mem.percent,
            "used": mem.used,
            "total": mem.total,
            "available": mem.available,
        },
        "swap": {"percent": swap.percent, "used": swap.used, "total": swap.total},
        "disk": {
            "percent": disk.percent,
            "used": disk.used,
            "total": disk.total,
            "read_bps": read_bps,
            "write_bps": write_bps,
            "partitions": get_disk_partitions(),
        },
        "network": {
            "sent_bps": net_sent,
            "recv_bps": net_recv,
            "sent_total": psutil.net_io_counters().bytes_sent,
            "recv_total": psutil.net_io_counters().bytes_recv,
        },
        "load": load,
        "uptime": int(time.time() - psutil.boot_time()),
        "process_count": total,
        "processes_cpu": by_cpu,
        "processes_memory": by_mem,
        "processes_all": all_procs,
        "system": f"{platform.system()} {platform.release()}",
        "sensors": get_sensors(),
    }


def record_history(snap):
    point = {
        "ts": snap["ts"],
        "cpu": snap["cpu"]["percent"],
        "memory": snap["memory"]["percent"],
        "swap": snap["swap"]["percent"],
        "disk": snap["disk"]["percent"],
        "read": snap["disk"]["read_bps"],
        "write": snap["disk"]["write_bps"],
        "net_sent": snap["network"]["sent_bps"],
        "net_recv": snap["network"]["recv_bps"],
    }
    history.append(point)
    return point


def kill_process(pid: int):
    if pid <= 4 or pid == os.getpid() or pid == os.getppid():
        return False, "This process is protected and cannot be stopped from the dashboard."
    try:
        proc = psutil.Process(pid)
        name = proc.name()
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except psutil.TimeoutExpired:
            proc.kill()
        _paused.discard(pid)
        return True, f"Stopped {name} (PID {pid})."
    except psutil.NoSuchProcess:
        return False, f"PID {pid} is no longer running."
    except psutil.AccessDenied:
        return False, f"Permission denied for PID {pid}. Run the backend with higher privileges to stop it."


def set_paused(pid: int, paused: bool):
    """Pause (SIGSTOP on POSIX / Suspend on Windows) or resume a process."""
    if pid <= 4 or pid == os.getpid() or pid == os.getppid():
        return False, "This process is protected and cannot be paused/resumed."
    try:
        proc = psutil.Process(pid)
        name = proc.name()
        if paused:
            if os.name == "nt":
                proc.suspend()
            else:
                proc.send_signal(19)  # SIGSTOP
            _paused.add(pid)
            return True, f"Paused {name} (PID {pid})."
        else:
            if os.name == "nt":
                proc.resume()
            else:
                proc.send_signal(18)  # SIGCONT
            _paused.discard(pid)
            return True, f"Resumed {name} (PID {pid})."
    except psutil.NoSuchProcess:
        return False, f"PID {pid} is no longer running."
    except psutil.AccessDenied:
        return False, f"Permission denied for PID {pid}."
    except Exception as e:
        return False, f"Could not change state for PID {pid}: {e}"