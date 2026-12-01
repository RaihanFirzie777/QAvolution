Set-Location c:\Project_Hackathon_Kiro
"export-check exists: " + (Test-Path QAvolution\.export-check) | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Encoding utf8
"--- git status protected ---" | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Append -Encoding utf8
git status --short -- QAvolution/src/screens/LoginScreen.tsx QAvolution/src/services/briam.ts QAvolution/src/utils/tokenStorage.ts QAvolution/src/constants/theme.ts QAvolution/src/navigation *>> c:\Project_Hackathon_Kiro\p4-final-verify.log
"--- config.ts diff stat ---" | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Append -Encoding utf8
git diff -- QAvolution/src/constants/config.ts *>> c:\Project_Hackathon_Kiro\p4-final-verify.log
"--- forbidden patterns ---" | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Append -Encoding utf8
Select-String -Path QAvolution\src\*.ts,QAvolution\src\*.tsx -Pattern 'CONFLUENCE_BASE_URL','CONFLUENCE_DEPLOYMENT','Basic ' -Recurse | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Append -Encoding utf8
"--- console. in new services ---" | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Append -Encoding utf8
Select-String -Path QAvolution\src\services\confluence*.ts,QAvolution\src\services\evidence*.ts,QAvolution\src\services\mediaPicker.ts,QAvolution\src\store\scenario.ts,QAvolution\src\utils\confluence*.ts -Pattern 'console\.' | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Append -Encoding utf8
"DONE" | Out-File c:\Project_Hackathon_Kiro\p4-final-verify.log -Append -Encoding utf8
