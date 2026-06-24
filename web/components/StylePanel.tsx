"use client";

import { useAppStore } from "../hooks/useUploadState";

const SNAP_PRESETS = [
  { label: "⬆ Дээр", captionX: 5, captionY: 8 },
  { label: "↕ Дунд", captionX: 5, captionY: 50 },
  { label: "⬇ Доор", captionX: 5, captionY: 85 },
] as const;

export default function StylePanel() {
  const { styleOptions, setStyleOptions } = useAppStore();

  return (
    <div
      style={{
        height: 168,
        background: "var(--surface)",
        borderTop: "1px solid rgba(255,255,255,0.07)",
        padding: "12px 16px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      {/* Row 1: font size + colors */}
      <div className="flex items-center gap-5">
        {/* Font size */}
        <div className="flex flex-col gap-1.5" style={{ minWidth: 130 }}>
          <label style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Үсгийн хэмжээ
          </label>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={12}
              max={72}
              step={2}
              value={styleOptions.fontSize}
              onChange={(e) => setStyleOptions({ fontSize: Number(e.target.value) })}
              style={{ flex: 1 }}
            />
            <span
              className="font-mono-code"
              style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", minWidth: 24, textAlign: "right" }}
            >
              {styleOptions.fontSize}
            </span>
          </div>
        </div>

        <div style={{ width: 1, height: 36, background: "rgba(255,255,255,0.07)" }} />

        {/* Text color */}
        <div className="flex flex-col gap-1.5">
          <label style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Өнгө
          </label>
          <input
            type="color"
            value={styleOptions.color}
            onChange={(e) => setStyleOptions({ color: e.target.value })}
          />
        </div>

        <div style={{ width: 1, height: 36, background: "rgba(255,255,255,0.07)" }} />

        {/* Outline */}
        <div className="flex flex-col gap-1.5" style={{ minWidth: 120 }}>
          <label style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Хүрээ
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={styleOptions.outlineColor}
              onChange={(e) => setStyleOptions({ outlineColor: e.target.value })}
            />
            <input
              type="range"
              min={0}
              max={8}
              step={1}
              value={styleOptions.outlineWidth}
              onChange={(e) => setStyleOptions({ outlineWidth: Number(e.target.value) })}
              style={{ flex: 1 }}
            />
            <span
              className="font-mono-code"
              style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", minWidth: 16, textAlign: "right" }}
            >
              {styleOptions.outlineWidth}
            </span>
          </div>
        </div>
      </div>

      <div style={{ height: 1, background: "rgba(255,255,255,0.07)" }} />

      {/* Row 2: snap position presets */}
      <div className="flex flex-col gap-1.5">
        <label style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: "0.06em", textTransform: "uppercase" }}>
          Байрлал
        </label>
        <div className="flex gap-2">
          {SNAP_PRESETS.map((preset) => {
            const active =
              Math.abs(styleOptions.captionY - preset.captionY) < 3 &&
              Math.abs(styleOptions.captionX - preset.captionX) < 3;
            return (
              <button
                key={preset.label}
                onClick={() => setStyleOptions({ captionX: preset.captionX, captionY: preset.captionY })}
                style={{
                  padding: "5px 14px",
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: "pointer",
                  border: active
                    ? "1px solid rgba(59,130,246,0.6)"
                    : "1px solid rgba(255,255,255,0.08)",
                  background: active
                    ? "rgba(59,130,246,0.15)"
                    : "rgba(255,255,255,0.04)",
                  color: active ? "#60a5fa" : "rgba(255,255,255,0.5)",
                  transition: "all 0.15s",
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
