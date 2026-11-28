@echo off
rem Lyricster · v0.2.1.2 · Build 32 · 2026-11-28
rem Baut den Installer der Desktop-App (Doppelklick). Ergebnis in Versionen\Lyricster-Setup-v<Version>-Build<N>.exe
rem Alle Meldungen stehen auch in App\bauen-log.txt
setlocal
chcp 65001 >nul
cd /d "%~dp0App"
node tools\bauen.js > bauen-log.txt 2>&1
set "RC=%errorlevel%"
type bauen-log.txt
echo.
if not "%RC%"=="0" echo *** FEHLER: Bitte die Meldungen oben an Claude schicken, sie stehen auch in App\bauen-log.txt
if "%RC%"=="0" echo *** FERTIG
pause
exit /b %RC%
