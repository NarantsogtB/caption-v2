import os
import json
import shutil
import subprocess
import tempfile

# secret_key.json нь backend/-с нэг дээш байна
_HERE = os.path.dirname(os.path.abspath(__file__))
GOOGLE_CREDENTIALS_PATH = os.path.join(_HERE, "..", "secret_key.json")
os.environ.setdefault(
    "GOOGLE_APPLICATION_CREDENTIALS",
    os.path.abspath(GOOGLE_CREDENTIALS_PATH),
)

from google.cloud.speech_v2 import SpeechClient
from google.cloud.speech_v2.types import cloud_speech
from google.api_core.client_options import ClientOptions
from google.api_core import exceptions as google_exceptions

from fastapi import FastAPI, File, UploadFile
from fastapi.responses import PlainTextResponse

# ==============================================================
LANGUAGE_CODE  = "mn-MN"
WORDS_PER_BLOCK = 4
CHUNK_SECONDS  = 55
LOCATION       = "us-central1"
# ==============================================================

app = FastAPI()


def extract_audio(video_path: str, output_dir: str) -> str:
    wav_path = os.path.join(output_dir, "audio.wav")
    cmd = [
        "ffmpeg", "-i", video_path,
        "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", "-y",
        wav_path,
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
    except FileNotFoundError:
        raise RuntimeError("ffmpeg олдсонгүй. `brew install ffmpeg` ажиллуулна уу.")
    if result.returncode != 0:
        if "no audio" in result.stderr.lower():
            raise RuntimeError("Видео файлд аудио трак байхгүй байна.")
        raise RuntimeError(f"ffmpeg алдаа:\n{result.stderr[-600:]}")
    if not os.path.exists(wav_path):
        raise RuntimeError("Аудио файл үүсгэхэд алдаа гарлаа.")
    return wav_path


def _get_duration(wav_path: str) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_streams", wav_path],
        capture_output=True, text=True,
    )
    data = json.loads(result.stdout)
    return float(data["streams"][0].get("duration", 0))


def chunk_audio(wav_path: str, output_dir: str, chunk_sec: int = CHUNK_SECONDS) -> list:
    import math
    duration = _get_duration(wav_path)
    if duration <= chunk_sec:
        return [wav_path]

    chunk_paths = []
    for i in range(math.ceil(duration / chunk_sec)):
        chunk_path = os.path.join(output_dir, f"chunk_{i:03d}.wav")
        subprocess.run(
            ["ffmpeg", "-i", wav_path, "-ss", str(i * chunk_sec),
             "-t", str(chunk_sec), "-c", "copy", "-y", chunk_path],
            capture_output=True, check=True,
        )
        chunk_paths.append(chunk_path)
    return chunk_paths


def transcribe_chunk(
    client: SpeechClient,
    chunk_path: str,
    chunk_index: int,
    project_id: str,
    chunk_sec: int = CHUNK_SECONDS,
) -> list:
    with open(chunk_path, "rb") as f:
        audio_bytes = f.read()

    config = cloud_speech.RecognitionConfig(
        auto_decoding_config=cloud_speech.AutoDetectDecodingConfig(),
        language_codes=[LANGUAGE_CODE],
        model="chirp_2",
        features=cloud_speech.RecognitionFeatures(enable_word_time_offsets=True),
    )
    request = cloud_speech.RecognizeRequest(
        recognizer=f"projects/{project_id}/locations/{LOCATION}/recognizers/_",
        config=config,
        content=audio_bytes,
    )

    try:
        response = client.recognize(request=request)
    except google_exceptions.GoogleAPICallError as exc:
        raise RuntimeError(f"Google STT API алдаа (chunk {chunk_index}): {exc}") from exc

    offset_sec = chunk_index * chunk_sec
    words = []
    for result in response.results:
        if not result.alternatives:
            continue
        for word_info in result.alternatives[0].words:
            start = word_info.start_offset.total_seconds() + offset_sec
            end = word_info.end_offset.total_seconds() + offset_sec
            if end <= start:
                end = start + 0.1
            words.append({"word": word_info.word, "start_time": start, "end_time": end})
    return words


def transcribe_audio(chunk_paths: list) -> list:
    with open(GOOGLE_CREDENTIALS_PATH) as _f:
        project_id = json.load(_f)["project_id"]
    client_options = ClientOptions(api_endpoint=f"{LOCATION}-speech.googleapis.com")
    client = SpeechClient(client_options=client_options)

    all_words = []
    for i, path in enumerate(chunk_paths):
        words = transcribe_chunk(client, path, i, project_id)
        all_words.extend(words)

    if not all_words:
        raise ValueError("Аудиод яриа илрэхгүй байна.")
    all_words.sort(key=lambda w: w["start_time"])
    return all_words


def group_words_into_blocks(words: list) -> list:
    blocks = []
    for block_num, i in enumerate(range(0, len(words), WORDS_PER_BLOCK), start=1):
        group = words[i: i + WORDS_PER_BLOCK]
        blocks.append({
            "index": block_num,
            "start": group[0]["start_time"],
            "end": group[-1]["end_time"],
            "text": " ".join(w["word"] for w in group),
        })
    return blocks


def seconds_to_srt_timestamp(seconds: float) -> str:
    total_ms = round(seconds * 1000)
    ms = total_ms % 1000
    total_s = total_ms // 1000
    s = total_s % 60
    m = (total_s // 60) % 60
    h = total_s // 3600
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def generate_srt(blocks: list) -> str:
    lines = []
    for block in blocks:
        lines.append(str(block["index"]))
        lines.append(f"{seconds_to_srt_timestamp(block['start'])} --> {seconds_to_srt_timestamp(block['end'])}")
        lines.append(block["text"])
        lines.append("")
    return "\n".join(lines)


def run_pipeline(video_path: str) -> str:
    tmp_dir = tempfile.mkdtemp(prefix="backend_caption_")
    try:
        wav_path = extract_audio(video_path, tmp_dir)
        chunk_paths = chunk_audio(wav_path, tmp_dir)
        words = transcribe_audio(chunk_paths)
        blocks = group_words_into_blocks(words)
        return generate_srt(blocks)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


@app.post("/transcribe", response_class=PlainTextResponse)
async def transcribe(video: UploadFile = File(...)):
    with tempfile.TemporaryDirectory(prefix="backend_upload_") as tmp:
        ext = os.path.splitext(video.filename or "input.mp4")[-1] or ".mp4"
        video_path = os.path.join(tmp, f"input{ext}")
        with open(video_path, "wb") as f:
            f.write(await video.read())
        return run_pipeline(video_path)
