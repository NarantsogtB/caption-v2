#!/usr/bin/env bash
# install-services.sh — caption-v2 launchd services-ийг суулгах/устгах
#
# Хэрэглээ:
#   scripts/install-services.sh install     # plist-уудыг load + асаана
#   scripts/install-services.sh uninstall   # бүгдийг unload + plist хэвээр үлдэнэ
#   scripts/install-services.sh restart     # дахин load
#   scripts/install-services.sh status      # одоогийн төлөв
#   scripts/install-services.sh url         # одоогийн trycloudflare.com URL-ийг log-аас гаргана

set -euo pipefail

LABELS=(com.captionv2.backend com.captionv2.web com.captionv2.tunnel)
LA_DIR="$HOME/Library/LaunchAgents"
LOG_DIR="$HOME/Library/Logs/caption-v2"

mkdir -p "$LOG_DIR"

cmd_install() {
    for label in "${LABELS[@]}"; do
        plist="$LA_DIR/$label.plist"
        if [[ ! -f "$plist" ]]; then
            echo "MISSING: $plist" >&2
            exit 1
        fi
        echo "loading $label"
        launchctl unload "$plist" 2>/dev/null || true
        launchctl load -w "$plist"
    done
    echo
    echo "done. tunnel URL-ийг харахын тулд:  $0 url"
}

cmd_uninstall() {
    for label in "${LABELS[@]}"; do
        plist="$LA_DIR/$label.plist"
        [[ -f "$plist" ]] && launchctl unload "$plist" 2>/dev/null || true
        echo "unloaded $label"
    done
}

cmd_restart() {
    cmd_uninstall
    cmd_install
}

cmd_status() {
    for label in "${LABELS[@]}"; do
        line=$(launchctl list | grep -E "^\S+\s+\S+\s+$label$" || true)
        if [[ -n "$line" ]]; then
            echo "RUNNING  $label  ($line)"
        else
            echo "STOPPED  $label"
        fi
    done
}

cmd_url() {
    local log="$LOG_DIR/tunnel.err.log"
    if [[ ! -f "$log" ]]; then
        echo "tunnel log байхгүй: $log" >&2
        exit 1
    fi
    url=$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$log" | tail -1 || true)
    if [[ -z "$url" ]]; then
        echo "URL хараахан гараагүй. Дахин туршина уу:  tail -F $log"
        exit 1
    fi
    echo "$url"
}

action="${1:-}"
case "$action" in
    install)   cmd_install ;;
    uninstall) cmd_uninstall ;;
    restart)   cmd_restart ;;
    status)    cmd_status ;;
    url)       cmd_url ;;
    *)
        echo "Usage: $0 {install|uninstall|restart|status|url}" >&2
        exit 1
        ;;
esac
