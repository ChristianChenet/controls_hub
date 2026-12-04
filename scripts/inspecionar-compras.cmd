@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\validar-bloqueio-nf.mjs" > "logs\validar-bloqueio-nf.log" 2>&1
