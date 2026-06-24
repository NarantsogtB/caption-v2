import { NextRequest } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { runPipeline } from "../../../lib/transcribeServer";

export async function POST(req: NextRequest) {
  const tmpDir = path.join(os.tmpdir(), `autocaption_${crypto.randomUUID()}`);
  await fs.mkdir(tmpDir, { recursive: true });

  const encoder = new TextEncoder();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();

  const sendEvent = async (data: object) => {
    try {
      await writer.write(
        encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
      );
    } catch {
      // client disconnected
    }
  };

  // Run pipeline asynchronously so we can stream SSE immediately
  (async () => {
    try {
      const formData = await req.formData();
      const videoFile = formData.get("video") as File | null;
      if (!videoFile) {
        await sendEvent({ error: "Видео файл хүлээгдэж байна." });
        return;
      }

      // Write video to disk (needed by ffmpeg)
      const ext = path.extname(videoFile.name) || ".mp4";
      const videoPath = path.join(tmpDir, `input${ext}`);
      const buffer = Buffer.from(await videoFile.arrayBuffer());
      await fs.writeFile(videoPath, buffer);

      const captions = await runPipeline(
        videoPath,
        tmpDir,
        async (step, pct) => {
          await sendEvent({ step, pct });
        }
      );

      await sendEvent({ done: true, captions });
    } catch (err) {
      await sendEvent({ error: String(err) });
    } finally {
      await writer.close();
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  })();

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
