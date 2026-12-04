@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\validar-excecoes-serie.mjs" > "logs\validar-excecoes-serie.log" 2>&1
