@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\seminovos-volume-auditar.mjs" > "logs\seminovos-volume-pos-validacao.log" 2>&1
