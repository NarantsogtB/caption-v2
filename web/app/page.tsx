"use client";

import TopBar from "../components/TopBar";
import VideoPlayer from "../components/VideoPlayer";
import CaptionEditor from "../components/CaptionEditor";
import StylePanel from "../components/StylePanel";
import ExportButton from "../components/ExportButton";
import { useVideoSync } from "../hooks/useVideoSync";

export default function Page() {
  const { videoRef, currentTime } = useVideoSync();

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ background: "#0f0f0f" }}>
      <TopBar />

      {/* Main workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left — video + style */}
        <div
          className="flex flex-col overflow-hidden"
          style={{
            width: "60%",
            borderRight: "1px solid rgba(255,255,255,0.07)",
          }}
        >
          <div className="flex-1 overflow-hidden">
            <VideoPlayer videoRef={videoRef} currentTime={currentTime} />
          </div>
          <StylePanel />
        </div>

        {/* Right — captions + export */}
        <div
          className="flex flex-col overflow-hidden"
          style={{ width: "40%" }}
        >
          <div className="flex-1 overflow-hidden">
            <CaptionEditor videoRef={videoRef} currentTime={currentTime} />
          </div>
          <ExportButton videoRef={videoRef} />
        </div>
      </div>
    </div>
  );
}
