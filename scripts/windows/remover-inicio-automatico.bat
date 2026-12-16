@echo off
chcp 65001 >nul
title Visitas Domiciliares CadUnico - Remover inicio automatico
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Clique com o botao direito neste arquivo e escolha "Executar como administrador".
  pause
  exit /b 1
)
call "%~dp0parar-servidor.bat" nopause
schtasks /Delete /TN "Visitas CadUnico" /F
netsh advfirewall firewall delete rule name="Visitas CadUnico"
echo Inicio automatico removido. Os dados (pasta dados) nao foram apagados.
pause
