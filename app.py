# ==============================================================
# ТОХИРГОО — ажиллуулахаас өмнө эдгээр утгуудыг тохируулна уу
# ==============================================================
GOOGLE_CREDENTIALS_PATH = "secret_key.json"   # Google service account JSON файлын зам
LANGUAGE_CODE           = "mn-MN"              # STT хэлний код (Монгол)
WORDS_PER_BLOCK         = 4                    # Нэг subtitle мөрт хэдэн үг байх
CHUNK_SECONDS           = 55                   # Аудиог хэдэн секундын хэсэгт хуваах (60с хязгаар)
LOCATION                = "us-central1"        # Chirp 2 бүс: us-central1 | europe-west4 | asia-southeast1
# ==============================================================

import os
import shutil
import subprocess
import sys
import tempfile

import json
import streamlit as st
from google.cloud.speech_v2 import SpeechClient
from google.cloud.speech_v2.types import cloud_speech
from google.api_core.client_options import ClientOptions
from google.api_core import exceptions as google_exceptions
from pydub import AudioSegment


# ──────────────────────────────────────────────
# 1. Аудио салгах
# ──────────────────────────────────────────────

def extract_audio(video_path: str, output_dir: str) -> str:
    """
    Видео файлаас аудиог салгаж, 16kHz mono WAV болгон хадгална.
    moviepy-г ашиглахгүйгээр ffmpeg-г шууд дуудна (pygame crash-аас зайлсхийнэ).

    Args:
        video_path:  Оролтын видео файлын зам (.mp4, .mov, гэх мэт)
        output_dir:  Гаралтын WAV файлыг хадгалах директорийн зам

    Returns:
        Хадгалагдсан audio.wav файлын бүтэн зам

    Raises:
        RuntimeError: Аудио трак байхгүй эсвэл ffmpeg алдаа гарвал
    """
    wav_path = os.path.join(output_dir, "audio.wav")
    cmd = [
        "ffmpeg",
        "-i", video_path,
        "-vn",               # видео трак орхих
        "-acodec", "pcm_s16le",  # 16-bit PCM
        "-ar", "16000",      # 16kHz
        "-ac", "1",          # mono
        "-y",                # гаралт файлыг дарж бичих
        wav_path,
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True)
    except FileNotFoundError:
        raise RuntimeError(
            "ffmpeg олдсонгүй. Терминалд `brew install ffmpeg` ажиллуулна уу."
        )
    if result.returncode != 0:
        # ffmpeg stderr дотор "Audio stream" олдохгүй бол тусгай мэдэгдэл
        if "no audio" in result.stderr.lower() or "does not contain any stream" in result.stderr.lower():
            raise RuntimeError("Видео файлд аудио трак байхгүй байна.")
        raise RuntimeError(f"ffmpeg аудио салгахад алдаа:\n{result.stderr[-600:]}")
    if not os.path.exists(wav_path):
        raise RuntimeError("Аудио файл үүсгэхэд алдаа гарлаа (ffmpeg гаралт хоосон).")
    return wav_path


# ──────────────────────────────────────────────
# 2. Аудиог хэсэгт хуваах
# ──────────────────────────────────────────────

def chunk_audio(wav_path: str, output_dir: str, chunk_sec: int = CHUNK_SECONDS) -> list:
    """
    WAV файлыг тогтмол урттай хэсэгт хуваана.
    Google STT synchronous recognize()-ийн 60 секундын хязгаараас хамгаалах зорилготой.

    Args:
        wav_path:   Оролтын WAV файлын зам
        output_dir: Chunk файлуудыг хадгалах директори
        chunk_sec:  Хэсэг тус бүрийн урт (секундаар)

    Returns:
        Chunk WAV файлуудын замуудын жагсаалт (нэг элемент = хуваагаагүй)
    """
    try:
        audio = AudioSegment.from_wav(wav_path)
    except Exception as exc:
        raise RuntimeError(f"Аудио уншихад алдаа: {exc}") from exc

    duration_ms = len(audio)
    chunk_ms    = chunk_sec * 1000

    # Хэт богино бол хуваах шаардлагагүй
    if duration_ms <= chunk_ms:
        return [wav_path]

    chunk_paths = []
    for i, start_ms in enumerate(range(0, duration_ms, chunk_ms)):
        segment   = audio[start_ms : start_ms + chunk_ms]
        chunk_path = os.path.join(output_dir, f"chunk_{i:03d}.wav")
        try:
            segment.export(chunk_path, format="wav")
        except Exception as exc:
            raise RuntimeError(f"Chunk {i} хадгалахад алдаа: {exc}") from exc
        chunk_paths.append(chunk_path)

    return chunk_paths


# ──────────────────────────────────────────────
# 3. Нэг chunk транскрипц хийх
# ──────────────────────────────────────────────

def transcribe_chunk(
    client: SpeechClient,
    chunk_path: str,
    chunk_index: int,
    project_id: str,
    chunk_sec: int = CHUNK_SECONDS,
) -> list:
    """
    Нэг chunk WAV файлыг Google STT-р транскрипц хийж, үгсийн жагсаалт буцаана.
    Timestamp-д chunk-ийн эхлэлийн offset нэмэгдэнэ.

    Args:
        client:      Эхлүүлсэн SpeechClient объект
        chunk_path:  Chunk WAV файлын зам
        chunk_index: Энэ chunk-ийн дугаар (0-с эхэлнэ)
        chunk_sec:   Нэг chunk-ийн урт секундаар

    Returns:
        [ {"word": str, "start_time": float, "end_time": float}, ... ]
    """
    try:
        with open(chunk_path, "rb") as f:
            audio_bytes = f.read()
    except OSError as exc:
        raise RuntimeError(f"Chunk файл нээхэд алдаа: {exc}") from exc

    config = cloud_speech.RecognitionConfig(
        auto_decoding_config=cloud_speech.AutoDetectDecodingConfig(),
        language_codes=[LANGUAGE_CODE],
        model="chirp_2",
        features=cloud_speech.RecognitionFeatures(
            enable_word_time_offsets=True,
        ),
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
            end   = word_info.end_offset.total_seconds()   + offset_sec
            # Zero-duration word хамгаалалт — зарим player татгалзана
            if end <= start:
                end = start + 0.1
            words.append({
                "word":       word_info.word,
                "start_time": start,
                "end_time":   end,
            })

    return words


# ──────────────────────────────────────────────
# 4. Бүх chunk-г транскрипц хийж нэгтгэх
# ──────────────────────────────────────────────

def transcribe_audio(chunk_paths: list, status_cb=None) -> list:
    """
    Бүх chunk-г дараалан транскрипц хийж нэгтгэсэн үгсийн жагсаалт буцаана.

    Args:
        chunk_paths: Chunk WAV замуудын жагсаалт
        status_cb:   Явцын мэдэгдэл дамжуулах callback (str → None)

    Returns:
        Нэгтгэсэн үгсийн жагсаалт, start_time-р эрэмбэлэгдсэн
    """
    try:
        with open(GOOGLE_CREDENTIALS_PATH) as _f:
            project_id = json.load(_f)["project_id"]
        client_options = ClientOptions(api_endpoint=f"{LOCATION}-speech.googleapis.com")
        client = SpeechClient(client_options=client_options)
    except Exception as exc:
        raise RuntimeError(
            f"Google STT клиент эхлүүлэхэд алдаа гарлаа. "
            f"secret_key.json зөв эсэхийг шалгана уу: {exc}"
        ) from exc

    all_words   = []
    total       = len(chunk_paths)

    for i, path in enumerate(chunk_paths):
        if status_cb:
            status_cb(f"Транскрипц хийж байна... ({i + 1}/{total})")
        words = transcribe_chunk(client, path, i, project_id)
        all_words.extend(words)

    if not all_words:
        raise ValueError(
            "Аудиод ямар ч яриа илрэхгүй байна. "
            "Видеонд дуу байгаа эсэх, хэлний тохиргоо зөв эсэхийг шалгана уу."
        )

    all_words.sort(key=lambda w: w["start_time"])
    return all_words


# ──────────────────────────────────────────────
# 5. Subtitle блок үүсгэх
# ──────────────────────────────────────────────

def group_words_into_blocks(words: list, words_per_block: int = WORDS_PER_BLOCK) -> list:
    """
    Үгсийг тогтмол тоотойгоор subtitle блокт нэгтгэнэ.

    Args:
        words:          [{word, start_time, end_time}, ...] жагсаалт
        words_per_block: Нэг блокт байх үгийн тоо

    Returns:
        [ {"index": int, "start": float, "end": float, "text": str}, ... ]
    """
    blocks = []
    for block_num, i in enumerate(range(0, len(words), words_per_block), start=1):
        group = words[i : i + words_per_block]
        blocks.append({
            "index": block_num,
            "start": group[0]["start_time"],
            "end":   group[-1]["end_time"],
            "text":  " ".join(w["word"] for w in group),
        })
    return blocks


# ──────────────────────────────────────────────
# 6. Timestamp форматлах
# ──────────────────────────────────────────────

def seconds_to_srt_timestamp(seconds: float) -> str:
    """
    Float секундыг SRT форматын timestamp болгоно: HH:MM:SS,mmm

    Args:
        seconds: Хөрвүүлэх хугацаа (секундаар)

    Returns:
        "HH:MM:SS,mmm" форматын string
    """
    total_ms = round(seconds * 1000)
    ms       = total_ms % 1000
    total_s  = total_ms // 1000
    s        = total_s % 60
    total_m  = total_s // 60
    m        = total_m % 60
    h        = total_m // 60
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


# ──────────────────────────────────────────────
# 7. SRT файл үүсгэх
# ──────────────────────────────────────────────

def generate_srt(blocks: list) -> str:
    """
    Subtitle блокуудаас стандарт SRT форматын текст үүсгэнэ.

    Args:
        blocks: group_words_into_blocks()-ийн гаралт

    Returns:
        SRT форматын бүтэн текст (UTF-8 string)
    """
    lines = []
    for block in blocks:
        start_ts = seconds_to_srt_timestamp(block["start"])
        end_ts   = seconds_to_srt_timestamp(block["end"])
        lines.append(str(block["index"]))
        lines.append(f"{start_ts} --> {end_ts}")
        lines.append(block["text"])
        lines.append("")   # блок хоорондын хоосон мөр
    return "\n".join(lines)


# ──────────────────────────────────────────────
# 8. Бүх дамжлагыг удирдах pipeline
# ──────────────────────────────────────────────

def run_pipeline(video_path: str, status_cb=None, progress_cb=None) -> str:
    """
    Видео → SRT хадмал хүртэлх бүх алхамыг дараалан гүйцэтгэнэ.
    Дуусмагц түр файлуудыг цэвэрлэнэ.

    Args:
        video_path:  Оролтын видео файлын зам
        status_cb:   Статус текст дамжуулах callback (str → None)
        progress_cb: Явц (0.0–1.0) дамжуулах callback (float → None)

    Returns:
        SRT форматын текст

    Raises:
        RuntimeError: Аудио, STT, эсвэл форматлах алдаа
        ValueError:   Аудиод яриа илрэхгүй
    """
    tmp_dir = tempfile.mkdtemp(prefix="autocaption_")
    try:
        # Алхам 1: Аудио салгах
        if status_cb:   status_cb("Аудио салгаж байна...")
        if progress_cb: progress_cb(0.1)
        wav_path = extract_audio(video_path, tmp_dir)

        # Алхам 2: Chunk-лах
        if status_cb:   status_cb("Аудиог хэсэгт хувааж байна...")
        if progress_cb: progress_cb(0.2)
        chunk_paths = chunk_audio(wav_path, tmp_dir)

        # Алхам 3: Транскрипц
        if progress_cb: progress_cb(0.3)
        words = transcribe_audio(chunk_paths, status_cb=status_cb)

        # Алхам 4: Блок үүсгэх
        if status_cb:   status_cb("Subtitle блокуудыг бэлдэж байна...")
        if progress_cb: progress_cb(0.85)
        blocks = group_words_into_blocks(words)

        # Алхам 5: SRT үүсгэх
        if status_cb:   status_cb("SRT файл үүсгэж байна...")
        if progress_cb: progress_cb(0.95)
        srt_content = generate_srt(blocks)

        if progress_cb: progress_cb(1.0)
        return srt_content

    finally:
        # Алдаа гарсан ч гарахгүй ч түр файлуудыг устгана
        shutil.rmtree(tmp_dir, ignore_errors=True)


# ──────────────────────────────────────────────
# 9. Streamlit UI
# ──────────────────────────────────────────────

def main():
    st.set_page_config(
        page_title="Autocaption — Монгол хадмал",
        page_icon="🎬",
        layout="centered",
    )

    st.title("🎬 Autocaption")
    st.caption("Google Cloud STT ашиглан видеогоос Монгол хадмал (.srt) автоматаар үүсгэнэ.")

    # ── Тохиргооны хайрцаг ──────────────────
    with st.expander("⚙️ Тохиргоо", expanded=False):
        st.code(
            f"Credentials: {GOOGLE_CREDENTIALS_PATH}\n"
            f"Хэл:         {LANGUAGE_CODE}\n"
            f"Үг/мөр:      {WORDS_PER_BLOCK}\n"
            f"Chunk хэмжээ: {CHUNK_SECONDS}с",
            language="text",
        )
        st.info(
            "Тохиргоог өөрчлөхийн тулд `app.py` файлын эхний хэсгийн "
            "ТОХИРГОО блокийг засна уу.",
            icon="ℹ️",
        )

    # ── Credentials шалгах ──────────────────
    # Апп ачаалахад шалгаж, байхгүй бол цааш явахгүй
    credentials_ok = os.path.isfile(GOOGLE_CREDENTIALS_PATH)
    if not credentials_ok:
        st.error(
            f"**`{GOOGLE_CREDENTIALS_PATH}` файл олдсонгүй.**\n\n"
            "Google Cloud Console-с service account key JSON файлыг татаж аваад, "
            f"`app.py`-тай нэг хавтсанд `{GOOGLE_CREDENTIALS_PATH}` нэрээр хадгална уу.\n\n"
            "Файл байрлах ёстой зам: "
            f"`{os.path.abspath(GOOGLE_CREDENTIALS_PATH)}`",
        )
        st.stop()

    st.success(f"Google credentials олдлоо: `{GOOGLE_CREDENTIALS_PATH}`", icon="✅")

    # ── Файл оруулах ────────────────────────
    st.divider()
    uploaded_file = st.file_uploader(
        "Видео файлаа сонгоно уу",
        type=["mp4", "mov", "avi", "mkv", "webm"],
        help="Дэмжигдэх форматууд: MP4, MOV, AVI, MKV, WebM",
    )

    if uploaded_file is None:
        st.info("Видео файл оруулсны дараа товчлуур гарч ирнэ.", icon="👆")
        return

    st.video(uploaded_file)

    # ── Хадмал үүсгэх товч ──────────────────
    st.divider()
    if not st.button("▶️ Хадмал үүсгэх", type="primary", use_container_width=True):
        return

    # Хэрэглэгч товч дарсан — pipeline ажиллуулна
    progress_bar   = st.progress(0.0, text="Бэлдэж байна...")
    status_display = st.empty()

    def update_status(msg: str):
        status_display.info(msg, icon="⏳")

    def update_progress(val: float):
        progress_bar.progress(val, text=f"{int(val * 100)}%")

    # Видео байтыг түр файлд хадгална (moviepy диск дээрх файл шаарддаг)
    suffix = os.path.splitext(uploaded_file.name)[-1] or ".mp4"
    tmp_video = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        tmp_video.write(uploaded_file.read())
        tmp_video.flush()
        tmp_video.close()

        srt_content = run_pipeline(
            tmp_video.name,
            status_cb=update_status,
            progress_cb=update_progress,
        )

    except (RuntimeError, ValueError) as exc:
        progress_bar.empty()
        status_display.empty()
        st.error(f"Алдаа гарлаа: {exc}", icon="❌")
        return
    except Exception as exc:
        progress_bar.empty()
        status_display.empty()
        st.error(f"Тодорхойгүй алдаа: {exc}", icon="❌")
        return
    finally:
        # Түр видео файлыг цэвэрлэнэ
        if os.path.exists(tmp_video.name):
            os.unlink(tmp_video.name)

    # ── Амжилтын харагдац ───────────────────
    status_display.empty()
    st.success("Хадмал амжилттай үүслээ!", icon="✅")

    # SRT файлын нэр видео нэрнээс үүсгэнэ
    base_name   = os.path.splitext(uploaded_file.name)[0]
    output_name = f"{base_name}.srt"

    st.download_button(
        label="⬇️ SRT файл татах",
        data=srt_content.encode("utf-8"),
        file_name=output_name,
        mime="text/plain",
        use_container_width=True,
        type="primary",
    )

    # SRT агуулгын урьдчилан харах
    with st.expander("📄 SRT агуулга харах", expanded=False):
        st.text(srt_content[:3000] + ("..." if len(srt_content) > 3000 else ""))


if __name__ == "__main__":
    os.environ.setdefault(
        "GOOGLE_APPLICATION_CREDENTIALS",
        os.path.abspath(GOOGLE_CREDENTIALS_PATH),
    )
    if len(sys.argv) > 1:
        # CLI mode: python3 app.py <video_path>
        # SRT stdout-д гарна; алдаа stderr-д гарна
        try:
            srt = run_pipeline(sys.argv[1])
            print(srt, end="")
        except Exception as exc:
            print(str(exc), file=sys.stderr)
            sys.exit(1)
    else:
        main()
