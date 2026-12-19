@echo off
cd /d %~dp0
cd frontend
call npm install
call npm run build
cd ..\backend
if not exist venv python -m venv venv
call venv\Scripts\activate
pip install -r requirements.txt
echo Open http://localhost:8000
uvicorn main:app --host 127.0.0.1 --port 8000
