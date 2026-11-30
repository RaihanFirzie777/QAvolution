$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
$env:CI = '1'
Set-Location c:\Project_Hackathon_Kiro\QAvolution
npx.cmd expo install expo-build-properties 2>&1 | Out-File -Encoding utf8 c:\Project_Hackathon_Kiro\task44-install.log
"EXIT $LASTEXITCODE" | Out-File -Append -Encoding utf8 c:\Project_Hackathon_Kiro\task44-install.log
