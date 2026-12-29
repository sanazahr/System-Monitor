import React, { useEffect, useState } from "react";

const THEMES = [
  { id: "dark", label: "Dark (default)", swatch: "#0b111a" },
  { id: "light", label: "Light", swatch: "#f4f7fb" },
  { id: "midnight", label: "Midnight Blue", swatch: "#060b17" },
  { id: "forest", label: "Forest Green", swatch: "#0a1510" },
  { id: "sunset", label: "Sunset", swatch: "#1a1014" },
];

function getInitialTheme() {
  const saved = localStorage.getItem("sm-theme");
  if (saved && THEMES.some((t) => t.id === saved)) return saved;
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
  return "dark";
}

export default function ThemeSwitcher() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("sm-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="theme-switcher">
      <button
        className="theme-btn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Change theme"
        title="Change theme (T to cycle)"
      >
        🎨 <span className="theme-label">{THEMES.find((t) => t.id === theme)?.label}</span>
      </button>
      {open && (
        <div className="theme-menu" role="listbox" onMouseLeave={() => setOpen(false)}>
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="option"
              aria-selected={t.id === theme}
              className={`theme-option ${t.id === theme ? "active" : ""}`}
              onClick={() => { setTheme(t.id); setOpen(false); }}
            >
              <span className="theme-swatch" style={{ background: t.swatch }} />
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}