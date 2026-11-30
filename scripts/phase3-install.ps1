$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
$env:CI = '1'
Set-Location c:\Project_Hackathon_Kiro\QAvolution
$log = 'c:\Project_Hackathon_Kiro\phase3-install.log'
"START $(Get-Date)" | Out-File -Encoding utf8 $log
npx.cmd expo install @react-native-async-storage/async-storage 2>&1 | Out-File -Append -Encoding utf8 $log
"INSTALL EXIT $LASTEXITCODE" | Out-File -Append -Encoding utf8 $log
"PACKAGE.JSON ENTRY:" | Out-File -Append -Encoding utf8 $log
Select-String -Path package.json -Pattern 'async-storage' 2>&1 | Out-File -Append -Encoding utf8 $log
"DONE" | Out-File -Append -Encoding utf8 $log
