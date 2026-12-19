import React from "react";

export default function StatCard({ title, value, sub, accent, onClick, active }) {
  return (
    <button
      type="button"
      className={`stat-card ${active ? "active" : ""}`}
      style={{ "--accent": accent }}
      onClick={onClick}
    >
      <div className="stat-title">{title}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
      <div className="stat-cta">Click to drill down →</div>
    </button>
  );
}