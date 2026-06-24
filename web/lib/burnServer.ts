import { spawn } from "child_process";
import fs from "fs/promises";
import path from "path";
import type { CaptionBlock, StyleOptions } from "./types";

// ── Helpers ────────────────────────────────────────────────────────────────

// ASS color: &HAABBGGRR (alpha=00 opaque, channels reversed)
function hexToAss(hex: string): string {
  const h = hex.replace("#", "");
  return `&H00${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`;
}

// ASS timestamp: H:MM:SS.cc
function toAssTime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const cs = Math.floor((s % 1) * 100);
  return `${h}:${pad(m)}:${pad(sec)}.${pad(cs)}`;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// ASS escaping: newlines → \N, protect brace override syntax
function escapeAss(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\n/g, "\\N");
}

// ── Video dimensions ───────────────────────────────────────────────────────

async function getVideoDimensions(
  videoPath: string
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      "ffprobe",
      [
        "-v", "quiet",
        "-select_streams", "v:0",
        "-show_entries", "stream=width,height",
        "-of", "csv=p=0",
        videoPath,
      ],
      { stdio: ["ignore", "pipe", "ignore"] }
    );
    let out = "";
    proc.stdout.on("data", (d: Buffer) => (out += d.toString()));
    proc.on("close", (code) => {
      const parts = out.trim().split(",").map(Number);
      if (parts.length === 2 && parts[0] && parts[1]) {
        resolve({ width: parts[0], height: parts[1] });
      } else {
        reject(new Error(`ffprobe failed (exit ${code}): "${out.trim()}"`));
      }
    });
    proc.on("error", reject);
  });
}

// ── ASS (hard subtitle) ────────────────────────────────────────────────────

const FONT_MAP: Record<string, string> = {
  "sans-serif": "Arial",
  "serif": "Times New Roman",
  "monospace": "Courier New",
};

// Browser preview renders the caption box at:
//   left = captionX%, top = captionY%, width = captionWidth%
// with text-align:center inside. ASS alignment=8 centers within the box defined
// by MarginL/MarginR; MarginV is the distance from the top edge.
function generateAss(
  captions: CaptionBlock[],
  style: StyleOptions,
  videoWidth: number,
  videoHeight: number,
  displayedHeight: number | null
): string {
  // styleOptions.fontSize/outlineWidth are in the preview's CSS pixels (sized
  // to the displayed video). Scale them up to the native video resolution so
  // the burn matches the preview.
  const fontScale =
    displayedHeight && displayedHeight > 0 ? videoHeight / displayedHeight : 1;
  const scaledFontSize = Math.round(style.fontSize * fontScale);
  const scaledOutline = Math.max(0, Math.round(style.outlineWidth * fontScale));

  const marginL = Math.round((style.captionX / 100) * videoWidth);
  const marginR = Math.round(
    Math.max(0, 1 - (style.captionX + style.captionWidth) / 100) * videoWidth
  );
  const marginV = Math.round((style.captionY / 100) * videoHeight);
  const fontName = FONT_MAP[style.fontName] ?? style.fontName;
  const primaryColor = hexToAss(style.color);
  const outlineColor = hexToAss(style.outlineColor);

  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${videoWidth}`,
    `PlayResY: ${videoHeight}`,
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,${fontName},${scaledFontSize},${primaryColor},${primaryColor},${outlineColor},&H00000000,1,0,0,0,100,100,0,0,1,${scaledOutline},0,8,${marginL},${marginR},${marginV},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...captions.map(
      (c) =>
        `Dialogue: 0,${toAssTime(c.start)},${toAssTime(c.end)},Default,,0,0,0,,${captionTextToAss(c, style.color)}`
    ),
  ].join("\n");
}

// Tokenize caption text the same way wordTokenizer.ts does (split lines by \n,
// then words by whitespace; wordIndex is a single counter across all lines)
// and wrap any word whose color overrides the default in ASS color tags.
function captionTextToAss(c: CaptionBlock, defaultColor: string): string {
  const defaultLower = defaultColor.toLowerCase();
  let wordIdx = 0;

  return c.text
    .split("\n")
    .map((line) =>
      line
        .split(" ")
        .filter(Boolean)
        .map((word) => {
          const idx = wordIdx++;
          const color = c.wordColors?.[idx];
          const escaped = escapeAss(word);
          if (color && color.toLowerCase() !== defaultLower) {
            return `{\\c${hexToAss(color)}}${escaped}{\\r}`;
          }
          return escaped;
        })
        .join(" ")
    )
    .join("\\N");
}

// ── Main export ────────────────────────────────────────────────────────────

export async function burnCaptions(
  inputPath: string,
  captions: CaptionBlock[],
  style: StyleOptions,
  fontPath: string | null,
  outDir: string,
  displayedHeight: number | null
): Promise<string> {
  const outputPath = path.join(outDir, "captioned.mp4");
  const ffmpegBin = await resolveFFmpegBin();
  const hasAss = await checkFfmpegAss(ffmpegBin);

  if (!hasAss) {
    throw new Error(
      "ffmpeg-д libass/ass filter дутаж байна. Caption-г видеонд pixel-р burn хийх боломжгүй. " +
      "Дараах командаар libass-тэй хувилбарыг суулгана уу:\n" +
      "  brew uninstall ffmpeg\n" +
      "  brew tap homebrew-ffmpeg/ffmpeg\n" +
      "  brew install homebrew-ffmpeg/ffmpeg/ffmpeg"
    );
  }

  const { width, height } = await getVideoDimensions(inputPath);
  const assContent = generateAss(captions, style, width, height, displayedHeight);
  const assPath = path.join(outDir, "subs.ass");
  await fs.writeFile(assPath, assContent, "utf-8");

  const assFilter = fontPath
    ? `ass=${assPath}:fontsdir=${path.dirname(fontPath)}`
    : `ass=${assPath}`;

  const args = [
    "-i", inputPath,
    "-vf", assFilter,
    "-c:v", "libx264",
    "-crf", "18",
    "-preset", "medium",
    "-c:a", "copy",
    "-movflags", "+faststart",
    "-y",
    outputPath,
  ];

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(ffmpegBin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    proc.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg burn failed (exit ${code}):\n${stderr.slice(-800)}`));
    });
    proc.on("error", reject);
  });

  return outputPath;
}

// ── FFmpeg resolution ──────────────────────────────────────────────────────

async function resolveFFmpegBin(): Promise<string> {
  const candidates = [
    "/opt/homebrew/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "ffmpeg",
  ];
  for (const bin of candidates) {
    if (await checkFfmpegExists(bin)) return bin;
  }
  return "ffmpeg";
}

function checkFfmpegExists(bin: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(bin, ["-version"], { stdio: ["ignore", "ignore", "ignore"] });
    proc.on("close", (code) => resolve(code === 0));
    proc.on("error", () => resolve(false));
  });
}

function checkFfmpegAss(bin: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(bin, ["-filters"], { stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    proc.stdout.on("data", (d: Buffer) => (out += d.toString()));
    proc.on("close", () => resolve(out.includes(" ass ")));
    proc.on("error", () => resolve(false));
  });
}
