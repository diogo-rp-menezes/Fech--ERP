param([Parameter(ValueFromRemainingArguments=$true)][string[]]$PnpmArguments)
$ErrorActionPreference = 'Stop'
& $env:FECHO_PNPM_PATH @PnpmArguments
exit $LASTEXITCODE
