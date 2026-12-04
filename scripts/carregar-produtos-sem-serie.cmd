@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\carregar-produtos-sem-serie.mjs" > "logs\carregar-produtos-sem-serie.log" 2>&1
