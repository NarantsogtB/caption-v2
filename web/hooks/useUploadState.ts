"use client";

import { create } from "zustand";
import type { CaptionBlock, StyleOptions } from "../lib/types";
import { defaultStyle } from "../lib/types";

interface AppState {
  // Video
  videoFile: File | null;
  videoSrc: string | null;

  // Captions
  captions: CaptionBlock[];

  // Font
  fontFile: File | null;
  fontSrc: string | null;
  fontName: string;

  // Style
  styleOptions: StyleOptions;

  // Progress
  isTranscribing: boolean;
  isBurning: boolean;
  progress: number;
  progressMessage: string;
  error: string | null;

  // Actions
  setVideoFile: (file: File) => void;
  setCaptions: (captions: CaptionBlock[]) => void;
  updateCaption: (index: number, text: string) => void;
  updateWordColor: (captionIndex: number, wordIndex: number, color: string) => void;
  setFontFile: (file: File, name: string) => void;
  setStyleOptions: (opts: Partial<StyleOptions>) => void;
  setTranscribing: (v: boolean) => void;
  setBurning: (v: boolean) => void;
  setProgress: (pct: number, msg: string) => void;
  setError: (msg: string | null) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  videoFile: null,
  videoSrc: null,
  captions: [],
  fontFile: null,
  fontSrc: null,
  fontName: "sans-serif",
  styleOptions: defaultStyle,
  isTranscribing: false,
  isBurning: false,
  progress: 0,
  progressMessage: "",
  error: null,

  setVideoFile: (file) => {
    const prev = get().videoSrc;
    if (prev) URL.revokeObjectURL(prev);
    set({ videoFile: file, videoSrc: URL.createObjectURL(file) });
  },

  setCaptions: (captions) => set({ captions }),

  updateCaption: (index, text) =>
    set((s) => ({
      captions: s.captions.map((c) => (c.index === index ? { ...c, text } : c)),
    })),

  updateWordColor: (captionIndex, wordIndex, color) =>
    set((s) => ({
      captions: s.captions.map((c) =>
        c.index !== captionIndex
          ? c
          : { ...c, wordColors: { ...(c.wordColors ?? {}), [wordIndex]: color } }
      ),
    })),

  setFontFile: (file, name) => {
    const prev = get().fontSrc;
    if (prev) URL.revokeObjectURL(prev);
    set({
      fontFile: file,
      fontSrc: URL.createObjectURL(file),
      fontName: name,
      styleOptions: { ...get().styleOptions, fontName: name },
    });
  },

  setStyleOptions: (opts) =>
    set((s) => ({ styleOptions: { ...s.styleOptions, ...opts } })),

  setTranscribing: (v) => set({ isTranscribing: v }),
  setBurning: (v) => set({ isBurning: v }),
  setProgress: (pct, msg) => set({ progress: pct, progressMessage: msg }),
  setError: (msg) => set({ error: msg }),
}));
