#!/usr/bin/env sh
# Start LifePilot (Termux or any Linux). Installs Flask the first time.
cd "$(dirname "$0")" || exit 1
python -c "import flask" 2>/dev/null || pip install flask
python app.py "$@"
