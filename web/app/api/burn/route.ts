import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import { createReadStream } from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { burnCaptions } from "../../../lib/burnServer";
import type { CaptionBlock, StyleOptions } from "../../../lib/types";

export async function POST(req: NextRequest) {
  const tmpDir = path.join(os.tmpdir(), `autocaption_burn_${crypto.randomUUID()}`);
  await fs.mkdir(tmpDir, { recursive: true });

  try {
    const formData = await req.formData();

    const videoFile = formData.get("video") as File | null;
    const srtText = formData.get("srt") as string | null;
    const fontFile = formData.get("font") as File | null;
    const styleJson = formData.get("style") as string | null;
    const displayedHeightRaw = formData.get("displayedHeight") as string | null;
    const displayedHeightNum = displayedHeightRaw ? Number(displayedHeightRaw) : NaN;
    const displayedHeight = Number.isFinite(displayedHeightNum) && displayedHeightNum > 0
      ? displayedHeightNum
      : null;

    if (!videoFile || !srtText) {
      return NextResponse.json(
        { error: "video and srt are required" },
        { status: 400 }
      );
    }

    // Write video
    const ext = path.extname(videoFile.name) || ".mp4";
    const videoPath = path.join(tmpDir, `input${ext}`);
    await fs.writeFile(videoPath, Buffer.from(await videoFile.arrayBuffer()));

    // Write font if provided
    let fontPath: string | null = null;
    if (fontFile && fontFile.size > 0) {
      const fontExt = path.extname(fontFile.name) || ".ttf";
      fontPath = path.join(tmpDir, `font${fontExt}`);
      await fs.writeFile(fontPath, Buffer.from(await fontFile.arrayBuffer()));
    }

    // Parse captions from SRT JSON (we send as JSON array from client)
    let captions: CaptionBlock[];
    try {
      captions = JSON.parse(srtText) as CaptionBlock[];
    } catch {
      return NextResponse.json({ error: "Invalid srt JSON" }, { status: 400 });
    }

    const style: StyleOptions = styleJson
      ? (JSON.parse(styleJson) as StyleOptions)
      : {
          fontSize: 32,
          color: "#ffffff",
          outlineColor: "#000000",
          outlineWidth: 3,
          captionX: 5,
          captionY: 85,
          captionWidth: 90,
          fontName: "sans-serif",
        };

    const outputPath = await burnCaptions(
      videoPath,
      captions,
      style,
      fontPath,
      tmpDir,
      displayedHeight
    );

    // Stream the output file back
    const stat = await fs.stat(outputPath);
    const stream = createReadStream(outputPath);

    // Clean up after streaming finishes
    stream.on("end", () => {
      fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return new Response(stream as any, {
      headers: {
        "Content-Type": "video/mp4",
        "Content-Disposition": 'attachment; filename="captioned.mp4"',
        "Content-Length": String(stat.size),
      },
    });
  } catch (err) {
    await fs.rm(tmpDir, { recursive: true, force: true });
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
