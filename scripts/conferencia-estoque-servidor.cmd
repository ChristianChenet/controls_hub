@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\conferencia-estoque-servidor.mjs" %1 > "C:\Control S Hub\logs\conferencia-estoque-servidor.log" 2>&1
