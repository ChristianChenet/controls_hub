@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\auditar-retorno-seminovos.mjs" > "logs\auditar-retorno-seminovos.log" 2>&1
