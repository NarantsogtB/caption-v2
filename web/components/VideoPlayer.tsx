"use client";

import { useRef, useMemo, useState, useEffect } from "react";
import { useAppStore } from "../hooks/useUploadState";
import { findActiveIndex } from "../lib/captionMatcher";
import { tokenizeCaption } from "../lib/wordTokenizer";

interface Props {
  videoRef: React.RefObject<HTMLVideoElement>;
  currentTime: number;
}

type DragState = {
  type: "move" | "resize-left" | "resize-right";
  startMouseX: number;
  startMouseY: number;
  startCaptionX: number;
  startCaptionY: number;
  startCaptionWidth: number;
  containerRect: DOMRect;
} | null;

function buildTextShadow(color: string, width: number): string {
  if (width === 0) return "none";
  const w = width;
  const shadows: string[] = [];
  for (let dx = -w; dx <= w; dx++) {
    for (let dy = -w; dy <= w; dy++) {
      if (dx === 0 && dy === 0) continue;
      shadows.push(`${dx}px ${dy}px 0 ${color}`);
    }
  }
  return shadows.join(", ");
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export default function VideoPlayer({ videoRef, currentTime }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { videoSrc, captions, styleOptions, fontSrc, fontName, setVideoFile, setStyleOptions } =
    useAppStore();

  const [isDragging, setIsDragging] = useState(false);
  const [isCaptionHovered, setIsCaptionHovered] = useState(false);
  const dragRef = useRef<DragState>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeIdx = useMemo(
    () => findActiveIndex(captions, currentTime),
    [captions, currentTime]
  );
  const activeCaption = activeIdx >= 0 ? captions[activeIdx] : null;

  const lines = useMemo(
    () => (activeCaption ? tokenizeCaption(activeCaption.text) : []),
    [activeCaption]
  );

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const rect = d.containerRect;
      const dxPct = ((e.clientX - d.startMouseX) / rect.width) * 100;
      const dyPct = ((e.clientY - d.startMouseY) / rect.height) * 100;

      if (d.type === "move") {
        setStyleOptions({
          captionX: clamp(d.startCaptionX + dxPct, 0, 100 - d.startCaptionWidth),
          captionY: clamp(d.startCaptionY + dyPct, 0, 95),
        });
      } else if (d.type === "resize-right") {
        setStyleOptions({
          captionWidth: clamp(d.startCaptionWidth + dxPct, 10, 100 - d.startCaptionX),
        });
      } else {
        const newW = clamp(d.startCaptionWidth - dxPct, 10, d.startCaptionX + d.startCaptionWidth);
        const newX = clamp(d.startCaptionX + dxPct, 0, d.startCaptionX + d.startCaptionWidth - 10);
        setStyleOptions({ captionX: newX, captionWidth: newW });
      }
    };

    const onUp = () => {
      dragRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [setStyleOptions]);

  const startDrag = (
    e: React.MouseEvent,
    type: "move" | "resize-left" | "resize-right"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    // Use container rect so CSS left/top % matches drag delta %
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      type,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startCaptionX: styleOptions.captionX,
      startCaptionY: styleOptions.captionY,
      startCaptionWidth: styleOptions.captionWidth,
      containerRect: rect,
    };
    setIsDragging(true);
  };

  const showHandles = isCaptionHovered || isDragging;

  return (
    <div className="w-full h-full flex items-center justify-center" style={{ background: "#0a0a0a" }}>
      {/* Custom font injection */}
      {fontSrc && (
        <style>{`@font-face { font-family: '${fontName}'; src: url('${fontSrc}'); }`}</style>
      )}

      {!videoSrc ? (
        /* Empty state */
        <div
          className="flex flex-col items-center justify-center gap-4 cursor-pointer select-none"
          style={{
            width: "80%",
            maxWidth: 480,
            aspectRatio: "16/9",
            border: "1.5px dashed rgba(255,255,255,0.12)",
            borderRadius: 12,
            background: "rgba(255,255,255,0.02)",
            transition: "border-color 0.2s, background 0.2s",
          }}
          onClick={() => fileInputRef.current?.click()}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(59,130,246,0.5)";
            (e.currentTarget as HTMLDivElement).style.background = "rgba(59,130,246,0.04)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(255,255,255,0.12)";
            (e.currentTarget as HTMLDivElement).style.background = "rgba(255,255,255,0.02)";
          }}
        >
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
            <rect x="3" y="9" width="42" height="30" rx="4" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
            <path d="M19 18l12 6-12 6V18z" fill="rgba(255,255,255,0.2)" />
            <rect x="7" y="4" width="4" height="8" rx="1" fill="rgba(255,255,255,0.15)" />
            <rect x="13" y="4" width="4" height="8" rx="1" fill="rgba(255,255,255,0.15)" />
            <rect x="31" y="4" width="4" height="8" rx="1" fill="rgba(255,255,255,0.15)" />
            <rect x="37" y="4" width="4" height="8" rx="1" fill="rgba(255,255,255,0.15)" />
          </svg>
          <div className="text-center">
            <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 15, fontWeight: 500, margin: 0 }}>
              Видео оруулна уу
            </p>
            <p style={{ color: "rgba(255,255,255,0.25)", fontSize: 12, margin: "4px 0 0" }}>
              MP4, MOV, AVI, MKV, WebM
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp4,.mov,.avi,.mkv,.webm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setVideoFile(f);
            }}
          />
        </div>
      ) : (
        /* Video with caption overlay */
        <div
          ref={containerRef}
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#000",
          }}
        >
          <video
            ref={videoRef}
            src={videoSrc}
            controls
            style={{
              maxWidth: "100%",
              maxHeight: "100%",
              display: "block",
            }}
          />
          {activeCaption && (
            /* Outer shell: absolute positioning relative to video element */
            <div
              style={{
                position: "absolute",
                left: `${styleOptions.captionX}%`,
                top: `${styleOptions.captionY}%`,
                width: `${styleOptions.captionWidth}%`,
                pointerEvents: "auto",
                cursor: isDragging ? "grabbing" : "grab",
              }}
              onMouseEnter={() => setIsCaptionHovered(true)}
              onMouseLeave={() => { if (!isDragging) setIsCaptionHovered(false); }}
              onMouseDown={(e) => startDrag(e, "move")}
            >
              {/* Left resize handle */}
              {showHandles && (
                <div
                  style={{
                    position: "absolute",
                    left: -6,
                    top: 0,
                    bottom: 0,
                    width: 8,
                    cursor: "ew-resize",
                    background: "rgba(59,130,246,0.55)",
                    borderRadius: "3px 0 0 3px",
                    zIndex: 1,
                  }}
                  onMouseDown={(e) => startDrag(e, "resize-left")}
                />
              )}
              {/* Right resize handle */}
              {showHandles && (
                <div
                  style={{
                    position: "absolute",
                    right: -6,
                    top: 0,
                    bottom: 0,
                    width: 8,
                    cursor: "ew-resize",
                    background: "rgba(59,130,246,0.55)",
                    borderRadius: "0 3px 3px 0",
                    zIndex: 1,
                  }}
                  onMouseDown={(e) => startDrag(e, "resize-right")}
                />
              )}
              {/* Inner content */}
              <div
                className="fade-in"
                style={{
                  textAlign: "center",
                  userSelect: "none",
                  fontFamily: styleOptions.fontName,
                  fontSize: `${styleOptions.fontSize}px`,
                  fontWeight: 700,
                  lineHeight: 1.3,
                  textShadow: buildTextShadow(styleOptions.outlineColor, styleOptions.outlineWidth),
                  outline: showHandles
                    ? "1.5px dashed rgba(59,130,246,0.7)"
                    : "1.5px solid transparent",
                  outlineOffset: "4px",
                  padding: "2px 0",
                }}
              >
                {lines.map((lineTokens, li) => (
                  <span key={li}>
                    {lineTokens.map((token, ti) => (
                      <span
                        key={token.wordIndex}
                        style={{
                          color:
                            activeCaption.wordColors?.[token.wordIndex] ??
                            styleOptions.color,
                        }}
                      >
                        {token.text}
                        {ti < lineTokens.length - 1 ? " " : ""}
                      </span>
                    ))}
                    {li < lines.length - 1 && <br />}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
