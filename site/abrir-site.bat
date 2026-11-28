@echo off
setlocal
chcp 65001 >nul
title Carina Owicki Nails - site local
cd /d "%~dp0"

set PORT=3000
set URL=http://localhost:%PORT%

rem --- ja esta rodando? entao so abre o navegador (evita duas instancias)
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%/api/catalog') | Out-Null; exit 0 } catch { exit 1 }"
if %errorlevel%==0 (
  echo Site ja esta rodando em %URL%
  start "" "%URL%"
  exit /b 0
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias, aguarde...
  call npm install || (pause & exit /b 1)
)

if not exist ".env.local" (
  echo Criando .env.local a partir do .env.example...
  copy ".env.example" ".env.local" >nul
)

rem --- banco local: migracoes pendentes + catalogo inicial so se o banco for novo
call npm run db:seed || (pause & exit /b 1)

echo Iniciando o servidor em uma janela separada...
start "Carina Owicki Nails - servidor" /min cmd /c "npm run dev"

echo Aguardando o site responder...
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 90;$i++){ try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%/api/catalog') | Out-Null; $ok=$true; break } catch { Start-Sleep -Seconds 1 } }; if(-not $ok){ exit 1 }"
if errorlevel 1 (
  echo O servidor demorou para responder. Veja a janela "Carina Owicki Nails - servidor".
  pause
  exit /b 1
)

start "" "%URL%"
echo Pronto: %URL%   (painel: %URL%/admin)
timeout /t 3 >nul
exit /b 0
