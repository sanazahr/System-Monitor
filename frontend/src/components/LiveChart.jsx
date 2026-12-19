import React from "react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { fmtTime } from "./format";

export default function LiveChart({ data, dataKey, color, label, unit = "%", domain = [0, 100] }) {
  const chartData = data.map((d) => ({ ...d, time: fmtTime(d.ts) }));
  return (
    <div className="chart-wrap">
      <div className="chart-header">
        <span className="chart-dot" style={{ background: color }} />
        <span className="chart-label">{label}</span>
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id={`grad-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.5} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
          <XAxis dataKey="time" tick={{ fill: "var(--chart-tick)", fontSize: 10 }} minTickGap={40} />
          <YAxis domain={domain} tick={{ fill: "var(--chart-tick)", fontSize: 10 }} width={40} />
          <Tooltip
            contentStyle={{
              background: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              borderRadius: 8,
              color: "var(--text)",
            }}
            labelStyle={{ color: "var(--muted)" }}
            formatter={(v) => [`${Number(v).toFixed(1)}${unit}`, label]}
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={2}
            fill={`url(#grad-${dataKey})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}