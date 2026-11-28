@echo off
rem Lyricster · Textspur rendern · v0.2.0.0 · Build 21 · 2026-11-28
cd /d "%~dp0"
set SONG=%~1
if "%SONG%"=="" set /p SONG=Welcher Song (Ordnername unter Songs)?
node Tools\render.js "%SONG%"
echo.
echo Fertig. Die Dateien liegen in Songs\%SONG%\Render\
pause
