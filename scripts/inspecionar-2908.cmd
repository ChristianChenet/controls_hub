@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\migrar-entrada-devolucoes.mjs" > "logs\migrar-entrada-devolucoes.log" 2>&1
