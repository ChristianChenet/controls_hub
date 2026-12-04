@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\aplicar-mapas-oficiais.mjs" %1 > "C:\Control S Hub\logs\aplicar-mapas-oficiais.log" 2>&1
