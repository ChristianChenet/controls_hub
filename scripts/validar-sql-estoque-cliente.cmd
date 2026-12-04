@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\validar-sql-estoque-cliente.mjs" > "C:\Control S Hub\logs\validar-sql-estoque-cliente.log" 2>&1
