@echo off
netsh interface portproxy delete v4tov4 listenport=8080 listenaddress=0.0.0.0
netsh interface portproxy add v4tov4 listenport=8080 listenaddress=0.0.0.0 connectaddress=127.0.0.1 connectport=5174
netsh advfirewall firewall delete rule name="Control S Hub Externo 8080"
netsh advfirewall firewall add rule name="Control S Hub Externo 8080" dir=in action=allow protocol=TCP localport=8080
netsh interface portproxy show all > "C:\Control S Hub\logs\portproxy-8080.log"
