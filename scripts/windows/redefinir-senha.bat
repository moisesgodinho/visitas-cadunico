@echo off
chcp 65001 >nul
title Visitas Domiciliares CadUnico - Redefinir senha
cd /d "%~dp0"
echo Gera uma senha provisoria nova (use se o administrador esquecer a senha).
echo Para os demais usuarios, use a aba Administracao do sistema.
echo.
set /p LOGIN=Usuario: 
node --disable-warning=ExperimentalWarning dist-server\servidor.mjs redefinir-senha "%LOGIN%"
pause
