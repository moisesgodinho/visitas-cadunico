@echo off
chcp 65001 >nul
rem Para o servidor iniciado pela tarefa agendada (necessario para atualizar o sistema).
net session >nul 2>&1
if errorlevel 1 (
  echo Clique com o botao direito neste arquivo e escolha "Executar como administrador".
  if not "%1"=="nopause" pause
  exit /b 1
)
schtasks /End /TN "Visitas CadUnico" >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*servidor.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
echo Servidor parado. Para ligar de novo: reinicie o computador ou execute instalar-inicio-automatico.bat.
if not "%1"=="nopause" pause
