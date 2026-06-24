# caption-v2 — Mac mini + Cloudflare Tunnel зааварчилгаа

Mongolian (mn-MN) видео captioning апп. Энэ зааварчилгаа нь **Mac mini дотор local-аар асаагаад Cloudflare Tunnel-ээр public-аар гаргах** деплой ба ажиллагааны бүх алхамыг агуулсан.

---

## 1. Архитектур

```
Internet (хэрэглэгчид)
   │  https://<random>.trycloudflare.com
   ▼
Cloudflare edge
   │  outbound tunnel (Mac mini-аас)
   ▼
┌─────────────────────────────── Mac mini ─────────────────────────────────┐
│                                                                          │
│  cloudflared  ──→  127.0.0.1:3000  (Next.js production server)           │
│                                                                          │
│  Next.js webapp (port 3000):                                             │
│    /                — React UI                                           │
│    /api/transcribe  — формоор хүлээж авч, FastAPI-руу forward            │
│    /api/burn        — ffmpeg + libass-ээр caption-г видеонд burn хийнэ   │
│                                                                          │
│  FastAPI backend (127.0.0.1:8000):                                       │
│    POST /transcribe — ffmpeg extract+chunk → Google STT v2 (chirp_2)     │
│                                                                          │
│  Local dependencies: ffmpeg, libass, Python venv, Node, cloudflared      │
└──────────────────────────────────────────────────────────────────────────┘
```

**Гол ялгаа vs Cloudflare Workers**:
- Workers биш — request body хязгаар байхгүй, 500MB видео ажиллана
- Outbound tunnel — Mac mini-ийн router-д port forward хэрэггүй
- Үнэгүй (trycloudflare.com anonymous tunnel)

---

## 2. Mac mini-д эхний удаа суулгах

### 2.1. Системийн dependency

```bash
# Homebrew (хэрэв байхгүй бол)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# ffmpeg (libass-тэй хувилбараар)
brew install ffmpeg

# libass идэвхтэй эсэхийг шалгах:
ffmpeg -filters | grep ' ass '
#   ... ass              V->V       Render ASS subtitles onto input video using the libass library.

# cloudflared
brew install cloudflared

# Node 20+ (хэрэв байхгүй бол)
brew install node

# Python 3.10+ (system Python ажиллана)
python3 --version
```

### 2.2. Repo татах

```bash
cd ~/Desktop/private
git clone <repo-url> caption-v2
cd caption-v2
```

### 2.3. Google service account credential

`secret_key.json`-ыг repo-руу **орохгүй** (`.gitignore`-д байна). Гараар тавина:

```bash
# Google Cloud Console-аас үүсгэсэн service account JSON-ыг хуулна:
cp /path/to/your-service-account.json /Users/natso/Desktop/private/caption-v2/secret_key.json
chmod 600 secret_key.json
```

Service account permission: `Cloud Speech Client` role.

### 2.4. Dependency суулгах

```bash
make install-backend   # Python venv + uvicorn + google-cloud-speech
make install-web       # npm install (Next.js + React)
```

---

## 3. Production-аар асаах

### 3.1. Жинхэнэ production build

```bash
make build-web   # Next.js .next/ үүсгэнэ. Code өөрчилсөн бүрд дахин ажиллуулна.
```

### 3.2. Гар авлагаар турших (foreground)

Гурван терминалд:

```bash
# Терминал A
make start-backend

# Терминал B
make start-web

# Терминал C
make start-tunnel
```

Терминал C-н stdout дотор `https://xxxxxxxx.trycloudflare.com` гарна — энэ нь public URL.

### 3.3. launchd services-ээр асаах (recommended — boot-д ассах)

```bash
make install-services
# → 3 plist load болж, бүгд background дотор асна
```

5–15 секундийн дараа tunnel URL log-д гарна:

```bash
scripts/install-services.sh url
# → https://xxxxxxxx.trycloudflare.com
```

**launchd services-ийн систем**:
- `~/Library/LaunchAgents/com.captionv2.backend.plist` → FastAPI
- `~/Library/LaunchAgents/com.captionv2.web.plist`     → Next.js
- `~/Library/LaunchAgents/com.captionv2.tunnel.plist`  → cloudflared

Бүгд `KeepAlive: true`, `RunAtLoad: true` — Mac mini reboot болоход автоматаар асна, унавал 10–15 секундийн дотор автомат restart хийгдэнэ.

### 3.4. Status & log

```bash
scripts/install-services.sh status
# RUNNING  com.captionv2.backend  (PID, exit, label)
# RUNNING  com.captionv2.web      ...
# RUNNING  com.captionv2.tunnel   ...

make tail-logs
# ~/Library/Logs/caption-v2/{backend,web,tunnel}.{log,err.log} бүгдийг real-time
```

Тус тусын лог:

```bash
tail -F ~/Library/Logs/caption-v2/backend.err.log
tail -F ~/Library/Logs/caption-v2/web.err.log
tail -F ~/Library/Logs/caption-v2/tunnel.err.log
```

---

## 4. Өдөр тутмын ажиллагаа

| Үйлдэл | Команд |
|---|---|
| Tunnel URL авах | `scripts/install-services.sh url` |
| Services restart | `make restart-services` |
| Services унтраах | `make uninstall-services` |
| Code update → дахин build & restart | `make build-web && make restart-services` |
| Log харах | `make tail-logs` |
| Web service status | `scripts/install-services.sh status` |

### Mac mini унтаагүй байх

System Settings → Battery (эсвэл Energy Saver) → **"Prevent computer from sleeping"** асаах. Display унтарсан ч болно, system унтах ёсгүй.

### Tunnel URL шинэчлэлт

Anonymous tunnel-н URL нь tunnel restart болох бүрд өөрчлөгдөнө. Mac mini reboot эсвэл `make restart-services` хийсний дараа дахин:

```bash
scripts/install-services.sh url
```

---

## 5. Тогтвортой URL — named tunnel (хожимхон)

Random URL биш тогтвортой `*.trycloudflare.com` эсвэл өөрийн домайн хэрэг болбол:

```bash
# 1. Cloudflare account-руу нэвтрэх (үнэгүй)
cloudflared tunnel login

# 2. Tunnel үүсгэх
cloudflared tunnel create caption

# 3. Config file үүсгэх (~/.cloudflared/config.yml)
cat > ~/.cloudflared/config.yml <<EOF
tunnel: caption
credentials-file: /Users/natso/.cloudflared/<tunnel-uuid>.json

ingress:
  - hostname: caption.example.com   # эсвэл *.cfargotunnel.com
    service: http://localhost:3000
  - service: http_status:404
EOF

# 4. DNS route үүсгэх (өөрийн домайн Cloudflare-д байх ёстой)
cloudflared tunnel route dns caption caption.example.com

# 5. tunnel.plist-ийг засах:
#   --url http://localhost:3000  →  run (config-аас уншина)
```

Дараа `make restart-services`.

---

## 6. Code update ажлын урсгал

```bash
# 1. Code өөрчилсний дараа
git pull   # эсвэл local commit

# 2. Frontend хувирсан бол build хэрэгтэй
make build-web

# 3. Backend хувирсан бол dependency шинэ суулгах
cd backend && venv/bin/pip install -r requirements.txt && cd ..

# 4. Бүгдийг restart
make restart-services

# 5. Tunnel URL шинэчлэгдсэн эсэхийг шалгах
scripts/install-services.sh url
```

---

## 7. Тулгардаг асуудал & шийдэл

### 7.1. `make build-web` алдаа гарвал

```bash
cd web
rm -rf .next node_modules
npm install
npm run build
```

### 7.2. Tunnel URL log-д гарахгүй байна

```bash
tail -50 ~/Library/Logs/caption-v2/tunnel.err.log
# "INF |  https://xxx.trycloudflare.com" мөр хайна
```

cloudflared нь URL-ийг stderr-руу бичдэг (stdout биш).

### 7.3. Backend "ffmpeg олдсонгүй" гэж алдаа

plist дотор `PATH=/opt/homebrew/bin` оруулсан ч, sanity:

```bash
launchctl getenv PATH
which ffmpeg
```

### 7.4. Google STT 401 / permission denied

```bash
# secret_key.json зөв path-д байгаа эсэх
ls -la /Users/natso/Desktop/private/caption-v2/secret_key.json

# Service account permission:
#   Google Cloud Console → IAM → Service Accounts
#   Тухайн SA дээр "Cloud Speech Client" role өгсөн эсэх
```

### 7.5. 500MB видео upload удаашрах

- Cloudflare edge → Mac mini тушаалын зурвас (band­width)-аас шууд хамаарна
- Mac mini-н upstream bandwidth-ийг шалгах: `speedtest-cli`
- Tunnel timeout ~100 сек байх — асар их видеотой бол `cloudflared` log-д "exceeded" гарах боломжтой; том файлыг chunked upload болгож код засах хэрэгтэй болж магад

### 7.6. Disk full асуудал

`/tmp/autocaption_*` түр зуурын folder-ууд өвлөгдөж магад. Mac mini-н temp хог цэвэрлэх:

```bash
find /var/folders -name 'autocaption_*' -mtime +1 -exec rm -rf {} + 2>/dev/null
```

---

## 8. Аюулгүй байдал

- **secret_key.json** repo-руу хэзээ ч орохгүй (`.gitignore`-д байна)
- Service хэрэглэгч анонимаар орох тул:
  - Rate-limit байхгүй → Mac mini хэт ачаалахаас сэргийлж IP allowlist эсвэл authentication хожим нэмж болно
  - Google STT cost-ийг сар бүр monitor хийх (Google Cloud → Billing → Speech-to-Text)
- Tunnel URL өргөн тарвал бот scrap-аас зайлсхийхийн тулд basic auth ирээдүйд нэмэхээр төлөвлөгөөтэй

---

## 9. Файл/командын товч лавлагаа

### Файлын байршил

```
caption-v2/
├── app.py                          # Streamlit UI (legacy, асаахгүй)
├── backend/
│   ├── server.py                   # FastAPI + Google STT (chirp_2)
│   ├── requirements.txt
│   └── venv/                       # ⛔️ gitignored
├── web/                            # Next.js webapp
│   ├── .env.production             # BACKEND_URL=http://127.0.0.1:8000
│   ├── .next/                      # ⛔️ gitignored (build артифакт)
│   ├── node_modules/               # ⛔️ gitignored
│   ├── app/api/{transcribe,burn}/route.ts
│   ├── lib/{transcribeServer,burnServer}.ts
│   └── package.json
├── scripts/
│   └── install-services.sh         # launchd-н helper
├── Makefile                        # бүх target
├── secret_key.json                 # ⛔️ gitignored (gcp creds)
└── CAPTION_SERVICE_GUIDELINE.md    # энэ файл

~/Library/LaunchAgents/
├── com.captionv2.backend.plist
├── com.captionv2.web.plist
└── com.captionv2.tunnel.plist

~/Library/Logs/caption-v2/
├── backend.{log,err.log}
├── web.{log,err.log}
└── tunnel.{log,err.log}
```

### Make target

| Target | Зориулалт |
|---|---|
| `install` | Streamlit + ffmpeg (legacy) |
| `install-backend` | FastAPI venv + dependency |
| `install-web` | Next.js dependency |
| `install-tunnel` | cloudflared |
| `build-web` | Next.js production build |
| `start-backend` | FastAPI foreground (no reload) |
| `start-web` | Next.js production foreground |
| `start-tunnel` | cloudflared anonymous tunnel foreground |
| `install-services` | 3 launchd plist load |
| `uninstall-services` | 3 launchd plist unload |
| `restart-services` | unload + load |
| `tail-logs` | бүх log real-time |
| `run-backend` | FastAPI dev (reload идэвхтэй, port 8000) |
| `dev-web` | Next.js dev (HMR) |
| `run` | Streamlit dev |

---

## 10. Цаашид өргөтгөх боломж

- **Named tunnel** — тогтвортой URL (§5)
- **Authentication** — Cloudflare Access эсвэл апп дотор basic auth
- **Rate-limit** — Mac mini-ийг хамгаалах
- **R2 backup** — видеог Cloudflare R2-руу backup хийх
- **Multi-user job queue** — concurrent транскрипц
- **Output retention policy** — хуучин captioned видеогуудыг автомат устгах
