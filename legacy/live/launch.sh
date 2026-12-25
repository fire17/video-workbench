#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
export GENIE_ROOT="${GENIE_ROOT:-$HOME/.local/share/genie-live/models}"
DATA="${GENIE_HOME:-$HOME/.local/share/genie-live}"
ENV="${GENIE_VENV:-$DATA/venv}"
PY="$ENV/bin/python"
export OPENBLAS_NUM_THREADS=1
unset PYTHONPATH
function verify_models() {
    "$PY" -B ../speech/get_blue.py "$GENIE_ROOT/blue" "$@"
    "$PY" -B get_brain.py "$GENIE_ROOT/qwen.gguf" "$@"
    "$PY" -B get_ear.py "$GENIE_ROOT" "$@"
    "$PY" -B get_stream.py "$GENIE_ROOT" "$@"
    "$PY" -B get_turn.py "$GENIE_ROOT" "$@"
    "$PY" -B get_intent.py "$GENIE_ROOT" "$@"
}
if [[ "$(uname -sm)" != "Linux x86_64" ]] || ! grep -qw avx2 /proc/cpuinfo;then echo 'Use x86-64 Linux with AVX2 or Ubuntu in WSL2 on a supported PC.';exit 1;fi
case "${1:-start}" in
 install)
    command -v curl >/dev/null || { echo 'Please install curl first.';exit 1; }
    py="${GENIE_PYTHON:-python3.12}"
    "$py" -c 'import ctypes,sys;assert sys.version_info[:2]==(3,12);ctypes.CDLL("libseccomp.so.2")'
    if [[ ! -x "$PY" ]];then "$py" -m venv "$ENV";fi
    "$PY" -m pip install --disable-pip-version-check -r requirements.txt
    "$PY" -m pip check
    verify_models
    echo 'Installation complete. Run bash launch.sh'
    ;;
 check)
    "$PY" -m pip check
    verify_models --check
    "$PY" -B ../speech/offline.py
    ;;
 start)
    if [[ ! -x "$PY" ]];then bash launch.sh install;fi
    verify_models --check
    echo "Open http://127.0.0.1:${GENIE_PORT:-8765} after all four services report ready."
    exec "$PY" -Bu server.py
    ;;
 *) echo 'Usage: bash launch.sh [install|check|start]';exit 1;;
esac
