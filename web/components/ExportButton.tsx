"use client";

import { useAppStore } from "../hooks/useUploadState";

interface Props {
  videoRef: React.RefObject<HTMLVideoElement>;
}

export default function ExportButton({ videoRef }: Props) {
  const {
    videoFile,
    captions,
    styleOptions,
    fontFile,
    isBurning,
    setBurning,
    setProgress,
    setError,
  } = useAppStore();

  const disabled = !videoFile || captions.length === 0 || isBurning;

  const handleExport = async () => {
    const videoEl = videoRef.current;
    if (disabled || !videoFile || !videoEl) return;

    setBurning(true);
    setError(null);
    setProgress(10, "Сервер рүү илгээж байна...");

    try {
      const displayedHeight = Math.round(videoEl.getBoundingClientRect().height);

      const fd = new FormData();
      fd.append("video", videoFile);
      fd.append("srt", JSON.stringify(captions));
      fd.append("style", JSON.stringify(styleOptions));
      fd.append("displayedHeight", String(displayedHeight));
      if (fontFile) fd.append("font", fontFile);

      setProgress(40, "Видеонд caption нэмж байна...");
      const res = await fetch("/api/burn", { method: "POST", body: fd });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      setProgress(90, "Татаж байна...");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "captioned.mp4";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setProgress(100, "Дууслаа!");
    } catch (err) {
      setError(String(err));
    } finally {
      setBurning(false);
    }
  };

  return (
    <button
      onClick={handleExport}
      disabled={disabled}
      style={{
        width: "100%",
        height: 52,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        background: disabled ? "rgba(59,130,246,0.3)" : "#3b82f6",
        border: "none",
        borderTop: "1px solid rgba(255,255,255,0.07)",
        color: disabled ? "rgba(255,255,255,0.4)" : "#fff",
        fontSize: 14,
        fontWeight: 600,
        fontFamily: "'DM Sans', sans-serif",
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "background 0.15s",
        letterSpacing: "-0.01em",
      }}
      onMouseEnter={(e) => {
        if (!disabled) (e.currentTarget as HTMLButtonElement).style.background = "#2563eb";
      }}
      onMouseLeave={(e) => {
        if (!disabled) (e.currentTarget as HTMLButtonElement).style.background = "#3b82f6";
      }}
    >
      {isBurning ? (
        <>
          <span className="spinner" />
          Боловсруулж байна...
        </>
      ) : (
        <>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path
              d="M8 2v9M4 8l4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M2 13h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          Видео татах
        </>
      )}
    </button>
  );
}
