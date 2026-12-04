@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\analise-estoque-servidor.mjs" > "C:\Control S Hub\logs\analise-estoque-servidor.log" 2>&1
