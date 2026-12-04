@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\recontar-duplicidades.mjs" --sincronizar > "logs\recontar-duplicidades.log" 2>&1
