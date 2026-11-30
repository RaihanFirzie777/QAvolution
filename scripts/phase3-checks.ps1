# Usage: phase3-checks.ps1 [jestPathFilter]
$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
$env:CI = '1'
$JestFilter = ''
if ($args.Count -gt 0) { $JestFilter = [string]$args[0] }
Set-Location c:\Project_Hackathon_Kiro\QAvolution
$log = 'c:\Project_Hackathon_Kiro\phase3-checks.log'
"START $(Get-Date)" | Out-File -Encoding utf8 $log
npx.cmd tsc --noEmit 2>&1 | Out-File -Append -Encoding utf8 $log
"TSC EXIT $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
npx.cmd expo-doctor 2>&1 | Out-File -Append -Encoding utf8 $log
"DOCTOR EXIT $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
if ($JestFilter -ne '') {
  "JEST FILTER: $JestFilter" | Out-File -Append -Encoding utf8 $log
  npx.cmd jest --watchAll=false $JestFilter 2>&1 | Out-File -Append -Encoding utf8 $log
} else {
  npx.cmd jest --watchAll=false 2>&1 | Out-File -Append -Encoding utf8 $log
}
"JEST EXIT $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
"DONE" | Out-File -Append -Encoding utf8 $log
