@echo off
chcp 65001 >nul
title Visitas Domiciliares CadUnico - Inicio automatico
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Clique com o botao direito neste arquivo e escolha "Executar como administrador".
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)
echo 1/3 Liberando a porta 8080 no Firewall do Windows (somente redes privadas e de dominio)...
netsh advfirewall firewall delete rule name="Visitas CadUnico" >nul 2>&1
netsh advfirewall firewall add rule name="Visitas CadUnico" dir=in action=allow protocol=TCP localport=8080 profile=private,domain
echo.
echo 2/3 Criando a tarefa que liga o servidor junto com o computador...
schtasks /Create /TN "Visitas CadUnico" /TR "\"%~dp0servico.bat\"" /SC ONSTART /RU SYSTEM /RL HIGHEST /F
echo.
echo 3/3 Ligando o servidor agora...
schtasks /Run /TN "Visitas CadUnico"
echo.
echo Pronto. O servidor liga sozinho sempre que o computador for ligado, mesmo sem ninguem entrar no Windows.
echo Abra no navegador: http://%COMPUTERNAME%:8080
echo Mensagens do servidor ficam em dados\servidor.log
pause
