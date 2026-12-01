$env:PATH="C:\Users\90187245\nodejs\node-v22.23.4-win-x64;"+$env:PATH
Set-Location c:\Project_Hackathon_Kiro\QAvolution
node node_modules\typescript\bin\tsc --noEmit *> c:\Project_Hackathon_Kiro\short-tsc.log
"EXIT=$LASTEXITCODE" | Add-Content c:\Project_Hackathon_Kiro\short-tsc.log
