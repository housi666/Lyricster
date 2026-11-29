@echo off
rem Lyricster · Textspur rendern (Songs unter Songs\) · v0.2.4.1 · Build 40 · 2026-11-29
rem In der App: Projekte > Song > Textspur (Entwurf 720p oder Final 4K60)
cd /d "%~dp0"
set SONG=%~1
if "%SONG%"=="" set /p SONG=Welcher Song (Ordnername unter Songs)?
node Tools\render.js "%SONG%"
echo.
echo Fertig. Die Dateien liegen in Songs\%SONG%\Render\
pause
