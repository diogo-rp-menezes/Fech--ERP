@echo off
setlocal
cd /d "%~dp0"
echo ============================================
echo   Gerando Instalador Unificado Fecho ERP
echo ============================================
echo.
node installer\scripts\build-installer.mjs %*
if errorlevel 1 (
  echo.
  echo Falha ao gerar o instalador. Verifique as mensagens acima.
  pause
  exit /b 1
)
echo.
echo Instalador pronto em: installer\out\FechoERP-Setup.exe
pause
