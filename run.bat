@echo off
echo ============================================================
echo   Smart Powered Interview ^& Communication Analyzer
echo ============================================================
echo.

cd /d "%~dp0backend"

echo [1/2] Installing Python dependencies...
"C:\Users\ashri\AppData\Local\Python\bin\python3.14.exe" -m pip install -r requirements.txt
echo.

echo [2/2] Starting server...
echo Server will be available at: http://localhost:5000
echo Press Ctrl+C to stop the server.
echo.

"C:\Users\ashri\AppData\Local\Python\bin\python3.14.exe" app.py

pause
