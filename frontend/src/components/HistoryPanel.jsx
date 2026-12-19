import React, { useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { fmtTime, fmtRate } from "./format";

const SERIES = {
  cpu: { key: "cpu", color: "var(--accent)", label: "CPU %", unit: "%" },
  memory: { key: "memory", color: "var(--accent-2)", label: "Memory %", unit: "%" },
  swap: { key: "swap", color: "#f472b6", label: "Swap %", unit: "%" },
  disk: { key: "disk", color: "var(--warn)", label: "Disk %", unit: "%" },
  io: { key: "io", color: "var(--ok)", label: "Disk I/O (bytes/s)", unit: "B/s" },
  net: { key: "net", color: "#fb923c", label: "Network (bytes/s)", unit: "B/s" },
};

export default function HistoryPanel({ history }) {
  const [selected, setSelected] = useState("cpu");
  const [showAll, setShowAll] = useState(false);

  const data = useMemo(() => {
    return history.map((p) => ({
      ts: p.ts,
      time: fmtTime(p.ts),
      cpu: Number((p.cpu || 0).toFixed(2)),
      memory: Number((p.memory || 0).toFixed(2)),
      swap: Number((p.swap || 0).toFixed(2)),
      disk: Number((p.disk || 0).toFixed(2)),
      io: Number(((p.read || 0) + (p.write || 0)).toFixed(0)),
      net: Number(((p.net_sent || 0) + (p.net_recv || 0)).toFixed(0)),
    }));
  }, [history]);

  if (data.length === 0) {
    return <div className="empty">Collecting history…</div>;
  }

  const series = showAll ? Object.values(SERIES) : [SERIES[selected]];

  return (
    <div className="history-panel">
      <div className="history-controls">
        <label>Chart series:</label>
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          disabled={showAll}
        >
          {Object.entries(SERIES).map(([k, s]) => (
            <option key={k} value={k}>
              {s.label}
            </option>
          ))}
        </select>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(e) => setShowAll(e.target.checked)}
          />
          Show all series
        </label>
      </div>

      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
          <XAxis
            dataKey="time"
            tick={{ fill: "var(--chart-tick)", fontSize: 10 }}
            minTickGap={50}
          />
          <YAxis tick={{ fill: "var(--chart-tick)", fontSize: 10 }} />

          <Tooltip
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              borderRadius: 8,
              color: "var(--text)",
            }}
            formatter={(v, name) => {
              const meta = Object.values(SERIES).find((s) => s.key === name);
              if (meta?.unit === "B/s") return [fmtRate(v), meta.label];
              return [`${Number(v).toFixed(1)}%`, meta?.label || name];
            }}
          />

          <Legend wrapperStyle={{ fontSize: 12 }} />

          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
              name={s.key}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>

      <div className="history-meta">
        {data.length} points · {data[0]?.time} → {data[data.length - 1]?.time}
      </div>
    </div>
  );
}