$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
Set-Location c:\Project_Hackathon_Kiro\QAvolution
$log = "c:\Project_Hackathon_Kiro\phase4-checks.log"
"=== START $(Get-Date -Format s) ===" | Out-File -FilePath $log -Encoding utf8

"=== TSC ===" | Out-File -FilePath $log -Append -Encoding utf8
cmd /c "node node_modules\typescript\bin\tsc --noEmit" *>> $log
"TSC EXIT $LASTEXITCODE" | Out-File -FilePath $log -Append -Encoding utf8

"=== EXPO-DOCTOR ===" | Out-File -FilePath $log -Append -Encoding utf8
cmd /c "npx.cmd expo-doctor" *>> $log
"EXPO-DOCTOR EXIT $LASTEXITCODE" | Out-File -FilePath $log -Append -Encoding utf8

"=== JEST ===" | Out-File -FilePath $log -Append -Encoding utf8
cmd /c "npx.cmd jest --watchAll=false" *>> $log
"JEST EXIT $LASTEXITCODE" | Out-File -FilePath $log -Append -Encoding utf8

"=== EXPORT ===" | Out-File -FilePath $log -Append -Encoding utf8
cmd /c "npx.cmd expo export --platform android --output-dir c:\Project_Hackathon_Kiro\QAvolution\.export-check" *>> $log
"EXPORT EXIT $LASTEXITCODE" | Out-File -FilePath $log -Append -Encoding utf8

Remove-Item -Recurse -Force -ErrorAction SilentlyContinue c:\Project_Hackathon_Kiro\QAvolution\.export-check
"=== DONE $(Get-Date -Format s) ===" | Out-File -FilePath $log -Append -Encoding utf8
