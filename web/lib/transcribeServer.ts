import fs from "fs/promises";
import path from "path";
import type { CaptionBlock } from "./types";
import { parseSRT } from "./srtParser";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8000";

export async function runPipeline(
  videoPath: string,
  _outDir: string,
  onProgress: (step: string, pct: number) => void,
): Promise<CaptionBlock[]> {
  onProgress("Транскрипц хийж байна...", 10);

  const videoBytes = await fs.readFile(videoPath);
  const form = new FormData();
  form.append("video", new Blob([videoBytes]), path.basename(videoPath));

  const res = await fetch(`${BACKEND_URL}/transcribe`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`Транскрипц алдаа: ${await res.text()}`);

  const srt = await res.text();
  const blocks = parseSRT(srt);
  if (blocks.length === 0)
    throw new Error("Аудиод яриа илрэхгүй байна. Видеонд дуу байгаа эсэхийг шалгана уу.");

  onProgress("Дууслаа", 100);
  return blocks;
}
