@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\validar-retorno-seminovos.mjs" > "logs\validar-retorno-seminovos.log" 2>&1
