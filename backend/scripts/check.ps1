$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
Set-Location "$PSScriptRoot\.."
Write-Output "== typecheck"
npm.cmd run typecheck 2>&1 | Out-String
Write-Output "== build"
npm.cmd run build 2>&1 | Out-String
Write-Output "== test"
npm.cmd test 2>&1 | Out-String
Write-Output "CHECK_DONE"
