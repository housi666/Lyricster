@echo off
rem Lyricster · TapTool allein im Browser (Songs unter Songs\) · v0.2.4.1 · Build 40 · 2026-11-29
rem In der App: Projekte > Song > «TapTool öffnen»
cd /d "%~dp0"
start "" "http://localhost:5177/"
node Tools\server.js
pause
