import type { CaptionBlock } from "./types";

// Strip BOM if present
function stripBom(str: string): string {
  return str.charCodeAt(0) === 0xfeff ? str.slice(1) : str;
}

function timestampToSeconds(ts: string): number {
  const [timePart, msPart] = ts.split(",");
  const [h, m, s] = timePart.split(":").map(Number);
  return h * 3600 + m * 60 + s + parseInt(msPart, 10) / 1000;
}

export function secondsToTimestamp(seconds: number): string {
  const totalMs = Math.round(seconds * 1000);
  const ms = totalMs % 1000;
  const totalS = Math.floor(totalMs / 1000);
  const s = totalS % 60;
  const totalM = Math.floor(totalS / 60);
  const m = totalM % 60;
  const h = Math.floor(totalM / 60);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

export function parseSRT(raw: string): CaptionBlock[] {
  const str = stripBom(raw).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const blocks: CaptionBlock[] = [];

  // Split on blank lines between blocks
  const segments = str.split(/\n\n+/);
  for (const seg of segments) {
    const lines = seg.trim().split("\n");
    if (lines.length < 3) continue;

    const index = parseInt(lines[0].trim(), 10);
    if (isNaN(index)) continue;

    const timeLine = lines[1].trim();
    const timeSep = timeLine.indexOf(" --> ");
    if (timeSep === -1) continue;

    const start = timestampToSeconds(timeLine.slice(0, timeSep));
    const end = timestampToSeconds(timeLine.slice(timeSep + 5));
    const text = lines.slice(2).join("\n").trim();

    blocks.push({ index, start, end, text });
  }

  return blocks;
}

export function serializeSRT(captions: CaptionBlock[]): string {
  return captions
    .map(
      (c) =>
        `${c.index}\n${secondsToTimestamp(c.start)} --> ${secondsToTimestamp(c.end)}\n${c.text}`
    )
    .join("\n\n") + "\n";
}
