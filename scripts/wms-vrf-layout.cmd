@echo off
cd /d "C:\Control S Hub"
"C:\Program Files\nodejs\node.exe" "C:\Control S Hub\scripts\wms-vrf-layout.mjs" --aplicar > "C:\Control S Hub\logs\wms-vrf-layout.log" 2>&1
