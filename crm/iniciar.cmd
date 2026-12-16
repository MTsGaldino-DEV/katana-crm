@echo off
chcp 65001 >nul
rem Sobe o Katana a partir da pasta crm. Feche esta janela para parar o servidor.
cd /d "%~dp0"
echo Katana: abra http://127.0.0.1:3200 no navegador.
echo.
node server.cjs
echo.
pause
