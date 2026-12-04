@echo off
setlocal
set "FECHO_PS=%ProgramFiles%\PowerShell\7\pwsh.exe"
if not exist "%FECHO_PS%" set "FECHO_PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
"%FECHO_PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Start-Fecho.ps1"
if errorlevel 1 (
  echo.
  echo O Fecho nao iniciou. Confira a mensagem acima.
  pause
)
endlocal
