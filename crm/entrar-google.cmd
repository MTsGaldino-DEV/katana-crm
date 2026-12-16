@echo off
chcp 65001 >nul
rem Uma vez só: entra na conta Google para a captura achar o Instagram sugerido pelo Maps.
cd /d "%~dp0"
node scripts\entrar-google.cjs
echo.
pause
