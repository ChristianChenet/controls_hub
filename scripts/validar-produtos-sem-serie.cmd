@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\validar-produtos-sem-serie.mjs" > "logs\validar-produtos-sem-serie.log" 2>&1
