"use client";

import { useRef } from "react";
import { useAppStore } from "../hooks/useUploadState";
import { parseSRT } from "../lib/srtParser";
import type { CaptionBlock } from "../lib/types";

export default function TopBar() {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const srtInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  const {
    videoFile,
    isTranscribing,
    isBurning,
    progress,
    progressMessage,
    error,
    setVideoFile,
    setCaptions,
    setFontFile,
    setTranscribing,
    setProgress,
    setError,
  } = useAppStore();

  const handleTranscribe = async () => {
    if (!videoFile || isTranscribing) return;
    setTranscribing(true);
    setProgress(0, "Бэлдэж байна...");
    setError(null);

    try {
      const formData = new FormData();
      formData.append("video", videoFile);

      const resp = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`Server error: ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });

        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const msg = JSON.parse(line.slice(6)) as {
              step?: string;
              pct?: number;
              done?: boolean;
              captions?: CaptionBlock[];
              error?: string;
            };
            if (msg.error) throw new Error(msg.error);
            if (msg.done && msg.captions) {
              setCaptions(msg.captions);
              setProgress(100, "Дууслаа!");
            } else if (msg.step !== undefined && msg.pct !== undefined) {
              setProgress(msg.pct, msg.step);
            }
          } catch (parseErr) {
            if (parseErr instanceof SyntaxError) continue;
            throw parseErr;
          }
        }
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setTranscribing(false);
    }
  };

  const showProgress = isTranscribing || isBurning;

  return (
    <>
      {/* Main bar */}
      <div
        style={{
          height: 56,
          background: "var(--surface)",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
          display: "flex",
          alignItems: "center",
          padding: "0 16px",
          gap: 8,
          flexShrink: 0,
          position: "relative",
        }}
      >
        {/* Logo */}
        <div
          style={{
            fontWeight: 600,
            fontSize: 15,
            letterSpacing: "-0.01em",
            marginRight: 12,
            color: "#f4f4f5",
          }}
        >
          <span style={{ opacity: 0.7 }}>Auto</span>caption
        </div>

        {/* Thin separator */}
        <div style={{ width: 1, height: 20, background: "rgba(255,255,255,0.1)", marginRight: 4 }} />

        {/* Upload video */}
        <button
          className="topbar-btn"
          onClick={() => videoInputRef.current?.click()}
          style={btnStyle(false)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
            <rect x="1" y="2" width="12" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
            <path d="M5 5l4 2-4 2V5z" fill="currentColor" />
          </svg>
          Видео
        </button>
        <input
          ref={videoInputRef}
          type="file"
          accept=".mp4,.mov,.avi,.mkv,.webm"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setVideoFile(f);
          }}
        />

        {/* Upload SRT */}
        <button
          onClick={() => srtInputRef.current?.click()}
          style={btnStyle(false)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
            <path d="M2 2h7l3 3v7H2V2z" stroke="currentColor" strokeWidth="1.2" />
            <path d="M9 2v3h3" stroke="currentColor" strokeWidth="1.2" />
            <path d="M4 7h6M4 9.5h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
          SRT
        </button>
        <input
          ref={srtInputRef}
          type="file"
          accept=".srt"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const text = await f.text();
            setCaptions(parseSRT(text));
          }}
        />

        {/* Upload font */}
        <button
          onClick={() => fontInputRef.current?.click()}
          style={btnStyle(false)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
            <path d="M2 11L5 3l3 8M3.5 8.5h3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M9 5v6M9 5a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          Font
        </button>
        <input
          ref={fontInputRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const name = f.name.replace(/\.[^.]+$/, "");
            setFontFile(f, name);
          }}
        />

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Generate captions */}
        <button
          onClick={handleTranscribe}
          disabled={!videoFile || isTranscribing}
          style={{
            ...btnStyle(true),
            opacity: !videoFile || isTranscribing ? 0.5 : 1,
            cursor: !videoFile || isTranscribing ? "not-allowed" : "pointer",
          }}
        >
          {isTranscribing ? (
            <>
              <span className="spinner" />
              {progressMessage || "Боловсруулж байна..."}
            </>
          ) : (
            <>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
                <path d="M7 1v2M7 11v2M1 7h2M11 7h2M3.05 3.05l1.41 1.41M9.54 9.54l1.41 1.41M3.05 10.95l1.41-1.41M9.54 4.46l1.41-1.41" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              Хадмал үүсгэх
            </>
          )}
        </button>

        {/* Progress bar at bottom of bar */}
        {showProgress && (
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: 2,
              background: "rgba(255,255,255,0.06)",
            }}
          >
            <div
              className="progress-shimmer"
              style={{
                height: "100%",
                width: `${progress}%`,
                transition: "width 0.4s ease",
                borderRadius: 1,
              }}
            />
          </div>
        )}
      </div>

      {/* Error bar */}
      {error && (
        <div
          className="fade-in"
          style={{
            background: "#450a0a",
            borderBottom: "1px solid rgba(239,68,68,0.3)",
            padding: "8px 16px",
            fontSize: 12,
            color: "#fca5a5",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ flexShrink: 0 }}>
            <circle cx="7" cy="7" r="6" stroke="#ef4444" strokeWidth="1.2" />
            <path d="M7 4v3.5M7 10v.5" stroke="#ef4444" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          <span style={{ flex: 1 }}>{error}</span>
          <button
            onClick={() => setError(null)}
            style={{ background: "none", border: "none", color: "#fca5a5", cursor: "pointer", padding: "0 4px", fontSize: 16, lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}

function btnStyle(primary: boolean): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "6px 12px",
    borderRadius: 7,
    fontSize: 13,
    fontWeight: 500,
    fontFamily: "'DM Sans', sans-serif",
    cursor: "pointer",
    border: primary ? "none" : "1px solid rgba(255,255,255,0.1)",
    background: primary ? "#3b82f6" : "rgba(255,255,255,0.05)",
    color: primary ? "#fff" : "rgba(255,255,255,0.7)",
    transition: "all 0.15s",
    whiteSpace: "nowrap" as const,
  };
}
