@echo off
rem Usado pela tarefa agendada (inicio automatico). Para uso manual, prefira iniciar-servidor.bat.
rem As mensagens do servidor vao para dados\servidor.log (ate 5 MB; os 3 anteriores ficam como .1, .2 e .3).
rem dados\servidor-falhas.log so recebe algo se o Node nao conseguir nem iniciar o servidor.
cd /d "%~dp0"
if not exist dados mkdir dados
node --disable-warning=ExperimentalWarning dist-server\servidor.mjs --log dados\servidor.log >> dados\servidor-falhas.log 2>&1
