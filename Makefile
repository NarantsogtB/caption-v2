.PHONY: run install run-web install-web dev-web build-web start-web \
	install-backend run-backend start-backend \
	install-tunnel start-tunnel \
	install-services uninstall-services restart-services tail-logs

# ─── Python / Streamlit (legacy, dev only) ───────────────────────
run:
	python3 -m streamlit run app.py

install:
	brew install ffmpeg
	pip install -r requirements.txt

# ─── Next.js web app ─────────────────────────────────────────────
install-web:
	brew install ffmpeg-full || true
	cd web && npm install

dev-web:
	cd web && npm run dev

build-web:
	cd web && npm run build

start-web:
	cd web && PORT=3000 HOSTNAME=0.0.0.0 BACKEND_URL=http://127.0.0.1:8000 npm run start

# ─── Python backend (FastAPI) ────────────────────────────────────
install-backend:
	cd backend && python3 -m venv venv && venv/bin/pip install -r requirements.txt

run-backend:
	cd backend && venv/bin/uvicorn server:app --reload --port 8000

start-backend:
	cd backend && venv/bin/uvicorn server:app --host 127.0.0.1 --port 8000

# ─── Cloudflare Tunnel ───────────────────────────────────────────
install-tunnel:
	brew install cloudflared

start-tunnel:
	cloudflared tunnel --url http://localhost:3000

# ─── launchd services (Mac mini production) ─────────────────────
install-services:
	bash scripts/install-services.sh install

uninstall-services:
	bash scripts/install-services.sh uninstall

restart-services:
	bash scripts/install-services.sh restart

tail-logs:
	tail -F ~/Library/Logs/caption-v2/*.log
