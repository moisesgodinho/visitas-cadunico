@echo off
rem Usado pela tarefa agendada (inicio automatico). Para uso manual, prefira iniciar-servidor.bat.
cd /d "%~dp0"
if not exist dados mkdir dados
node --disable-warning=ExperimentalWarning dist-server\servidor.mjs >> dados\servidor.log 2>&1
