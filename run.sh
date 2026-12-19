#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
( cd frontend && npm install && npm run build )
cd backend
[ -d venv ] || python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
echo "Open http://localhost:8000"
uvicorn main:app --host 127.0.0.1 --port 8000


# cd project_OS
# ./run.sh          # Windows: run.batuvicorn main: