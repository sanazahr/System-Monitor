import { useEffect, useRef, useState, useCallback } from "react";

const WS_URL = `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`;
const STATS_URL = "/api/stats";
const HISTORY_URL = "/api/history";

export function useSystemStats() {
  const [snapshot, setSnapshot] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const wsRef = useRef(null);
  const pollRef = useRef(null);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(HISTORY_URL);
      if (res.ok) {
        const data = await res.json();
        setHistory(data);
      }
    } catch {
      /* silent */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const openWs = () => {
      try {
        const ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onmessage = (ev) => {
          try {
            const data = JSON.parse(ev.data);
            if (cancelled) return;

            setSnapshot(data);
            setLoading(false);

            setHistory((prev) => {
              const next = [
                ...prev,
                {
                  ts: data.ts,
                  cpu: data.cpu.percent,
                  memory: data.memory.percent,
                  swap: data.swap.percent,
                  disk: data.disk.percent,
                  read: data.disk.read_bps,
                  write: data.disk.write_bps,
                  net_sent: data.network.sent_bps,
                  net_recv: data.network.recv_bps,
                },
              ];
              return next.length > 1800 ? next.slice(-1800) : next;
            });
          } catch {
            /* ignore bad json */
          }
        };

        ws.onerror = () => {
          if (wsRef.current === ws) {
            wsRef.current = null;
            startPolling();
          }
        };
      } catch {
        startPolling();
      }
    };

    const startPolling = () => {
      if (pollRef.current) return;

      const tick = async () => {
        try {
          const res = await fetch(STATS_URL);
          if (res.ok) {
            const data = await res.json();
            if (!cancelled) {
              setSnapshot(data);
              setLoading(false);
            }
          }
        } catch {
          /* ignore */
        }
      };

      tick();
      pollRef.current = setInterval(tick, 2000);
    };

    fetchHistory();
    openWs();

    return () => {
      cancelled = true;
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          /* ignore */
        }
        wsRef.current = null;
      }
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [fetchHistory]);

  return { snapshot, history, loading, refreshHistory: fetchHistory };
}

async function postJson(url) {
  const res = await fetch(url, { method: "POST" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || "Request failed");
  return data;
}

export const killProcess = (pid) => postJson(`/api/processes/${pid}/kill`);
export const pauseProcess = (pid) => postJson(`/api/processes/${pid}/pause`);
export const resumeProcess = (pid) => postJson(`/api/processes/${pid}/resume`);