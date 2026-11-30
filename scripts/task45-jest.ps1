"START" | Out-File c:\Project_Hackathon_Kiro\task45-start.log
$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
$env:CI = '1'
Set-Location c:\Project_Hackathon_Kiro\QAvolution
npx.cmd jest --watchAll=false src/__tests__/bugCondition.test.ts *> c:\Project_Hackathon_Kiro\task45-jest.log
"EXIT $LASTEXITCODE" | Out-File -Append c:\Project_Hackathon_Kiro\task45-jest.log
