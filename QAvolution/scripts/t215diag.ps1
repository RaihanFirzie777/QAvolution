"started $(Get-Date)" | Out-File c:\Project_Hackathon_Kiro\t215diag.txt
$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"; $env:CI='1'; Set-Location c:\Project_Hackathon_Kiro\QAvolution
npx.cmd jest --watchAll=false src/store/__tests__/scenario.p9 2>&1 | Out-File c:\Project_Hackathon_Kiro\t215p4.log
"JEST EXIT $LASTEXITCODE" | Add-Content c:\Project_Hackathon_Kiro\t215p4.log
