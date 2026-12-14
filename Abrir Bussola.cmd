@echo off
cd /d "%~dp0"
start "Bussola (servidor)" /min cmd /c npm start
timeout /t 2 /nobreak >nul
start "" http://localhost:5340
