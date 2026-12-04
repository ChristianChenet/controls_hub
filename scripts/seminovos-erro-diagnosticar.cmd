@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\seminovos-erro-diagnosticar.mjs" > "logs\seminovos-erro-diagnosticar.log" 2>&1
