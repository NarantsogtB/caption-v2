"use client";

import { useEffect, useRef, useMemo } from "react";
import { useAppStore } from "../hooks/useUploadState";
import { findActiveIndex } from "../lib/captionMatcher";
import { secondsToTimestamp } from "../lib/srtParser";
import { tokenizeCaption } from "../lib/wordTokenizer";

interface Props {
  videoRef: React.RefObject<HTMLVideoElement>;
  currentTime: number;
}

export default function CaptionEditor({ videoRef, currentTime }: Props) {
  const { captions, updateCaption, updateWordColor, styleOptions } = useAppStore();
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const activeIdx = useMemo(
    () => findActiveIndex(captions, currentTime),
    [captions, currentTime]
  );

  // Auto-scroll active caption into view
  useEffect(() => {
    if (activeIdx < 0) return;
    const block = captions[activeIdx];
    if (!block) return;
    const el = itemRefs.current.get(block.index);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activeIdx, captions]);

  if (captions.length === 0) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center gap-3"
        style={{ color: "rgba(255,255,255,0.2)" }}
      >
        <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
          <rect x="4" y="8" width="32" height="24" rx="4" stroke="currentColor" strokeWidth="1.5" />
          <path d="M9 16h22M9 20h16M9 24h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <p style={{ fontSize: 13, fontWeight: 500 }}>Хадмал байхгүй</p>
        <p style={{ fontSize: 12, color: "rgba(255,255,255,0.12)", textAlign: "center", maxWidth: 180 }}>
          Видео оруулаад "Хадмал үүсгэх" товчийг дарна уу
        </p>
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      className="h-full overflow-y-auto"
      style={{ padding: "8px 10px" }}
    >
      {captions.map((block, i) => {
        const isActive = i === activeIdx;
        return (
          <div
            key={block.index}
            ref={(el) => {
              if (el) itemRefs.current.set(block.index, el);
              else itemRefs.current.delete(block.index);
            }}
            onClick={() => {
              if (videoRef.current) videoRef.current.currentTime = block.start;
            }}
            style={{
              borderRadius: 8,
              marginBottom: 4,
              padding: "8px 10px",
              background: isActive ? "#1e2d45" : "var(--surface)",
              border: isActive
                ? "1px solid rgba(59,130,246,0.5)"
                : "1px solid rgba(255,255,255,0.05)",
              cursor: "pointer",
              transition: "background 0.15s, border-color 0.15s",
            }}
          >
            {/* Header row */}
            <div
              className="flex items-center gap-2 mb-1"
              style={{ pointerEvents: "none" }}
            >
              <span
                className="font-mono-code"
                style={{
                  fontSize: 10,
                  color: isActive ? "#60a5fa" : "rgba(255,255,255,0.25)",
                  letterSpacing: "0.02em",
                }}
              >
                {String(block.index).padStart(3, "0")}
              </span>
              <span
                className="font-mono-code"
                style={{
                  fontSize: 10,
                  color: isActive ? "#60a5fa" : "rgba(255,255,255,0.2)",
                }}
              >
                {secondsToTimestamp(block.start).slice(0, -4)} → {secondsToTimestamp(block.end).slice(0, -4)}
              </span>
            </div>

            {/* Editable text */}
            <textarea
              value={block.text}
              rows={2}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => updateCaption(block.index, e.target.value)}
              style={{
                width: "100%",
                background: "transparent",
                border: "none",
                color: isActive ? "#fff" : "rgba(255,255,255,0.75)",
                fontSize: 13,
                fontFamily: "'DM Sans', sans-serif",
                lineHeight: 1.5,
                resize: "none",
                padding: 0,
                cursor: "text",
              }}
            />
            {/* Word color chips — shown only for active caption */}
            {isActive && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 4 }}
              >
                {tokenizeCaption(block.text).flat().map((token) => (
                  <label
                    key={token.wordIndex}
                    style={{ display: "flex", alignItems: "center", gap: 2, cursor: "pointer" }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        color: block.wordColors?.[token.wordIndex] ?? styleOptions.color,
                        background: "rgba(255,255,255,0.06)",
                        borderRadius: 3,
                        padding: "1px 5px",
                        border: "1px solid rgba(255,255,255,0.08)",
                      }}
                    >
                      {token.text}
                    </span>
                    <input
                      type="color"
                      value={block.wordColors?.[token.wordIndex] ?? styleOptions.color}
                      onChange={(e) => updateWordColor(block.index, token.wordIndex, e.target.value)}
                      style={{
                        width: 14,
                        height: 14,
                        padding: 0,
                        border: "none",
                        background: "none",
                        cursor: "pointer",
                        borderRadius: 2,
                        flexShrink: 0,
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
