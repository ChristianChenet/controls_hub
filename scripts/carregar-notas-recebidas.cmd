@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\carregar-notas-recebidas.mjs" > "logs\carregar-notas-recebidas.log" 2>&1
