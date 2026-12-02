$env:PATH="C:\Users\90187245\nodejs\node-v22.23.4-win-x64;"+$env:PATH
Set-Location c:\Project_Hackathon_Kiro\QAvolution
$L='c:\Project_Hackathon_Kiro\ei-verify.log'
Remove-Item $L -ErrorAction SilentlyContinue
function Run($name,$cmd){ "=== $name" | Add-Content $L; cmd /c "$cmd 2>&1" | Out-String | Add-Content $L; "EXIT=$LASTEXITCODE" | Add-Content $L }
Run 'git' 'git status --short'
Run 'grep' 'findstr /n launch src\__tests__\bugCondition.test.ts'
Run 'tsc' 'node node_modules\typescript\bin\tsc --noEmit'
Run 'jest-targeted' 'npx.cmd jest --watchAll=false src/__tests__ src/services/__tests__/openApp.launch.test.ts'
Run 'jest-full' 'npx.cmd jest --watchAll=false'
Run 'doctor' 'npx.cmd expo-doctor'
"DONE" | Add-Content $L
