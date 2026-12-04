@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\permissoes-grupo-logistica.mjs" --aplicar > "logs\permissoes-grupo-logistica.log" 2>&1
