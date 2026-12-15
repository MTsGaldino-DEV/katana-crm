@echo off
rem Sobe o CRM a partir da pasta crm. Feche esta janela para parar o servidor.
cd /d "%~dp0"
echo CRM de biolink: abra http://127.0.0.1:3200 no navegador.
echo.
node server.cjs
echo.
pause
