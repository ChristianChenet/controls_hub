@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\validar-enderecos-seminovos.mjs" > "logs\validar-enderecos-seminovos.log" 2>&1
