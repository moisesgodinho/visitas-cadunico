@echo off
chcp 65001 >nul
title Visitas Domiciliares CadUnico - Servidor
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)
echo Iniciando o servidor. Deixe esta janela aberta enquanto a equipe usa o sistema.
node --disable-warning=ExperimentalWarning dist-server\servidor.mjs
pause
