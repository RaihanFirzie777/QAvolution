$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
$env:CI = '1'
Set-Location c:\Project_Hackathon_Kiro\QAvolution
npx.cmd tsc --noEmit 2>&1 | Out-File -Encoding utf8 c:\Project_Hackathon_Kiro\task44-doctor.log
"TSC EXIT $LASTEXITCODE" | Out-File -Append -Encoding utf8 c:\Project_Hackathon_Kiro\task44-doctor.log
npx.cmd expo-doctor 2>&1 | Out-File -Append -Encoding utf8 c:\Project_Hackathon_Kiro\task44-doctor.log
"DOCTOR EXIT $LASTEXITCODE" | Out-File -Append -Encoding utf8 c:\Project_Hackathon_Kiro\task44-doctor.log
