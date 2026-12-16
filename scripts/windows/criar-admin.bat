@echo off
chcp 65001 >nul
title Visitas Domiciliares CadUnico - Criar administrador
cd /d "%~dp0"
echo Criar um administrador do sistema
echo.
set /p LOGIN=Usuario para entrar (ex.: maria.silva): 
set /p NOME=Nome completo: 
node --disable-warning=ExperimentalWarning dist-server\servidor.mjs criar-admin "%LOGIN%" "%NOME%"
echo Anote a senha provisoria acima. No primeiro acesso o sistema pede uma senha nova.
pause
