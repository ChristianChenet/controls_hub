@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "scripts\auditar-itag-edvaldo.mjs" --validar > "logs\auditar-itag-edvaldo.log" 2>&1

