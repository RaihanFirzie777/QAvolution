$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;" + $env:PATH
Set-Location c:\Project_Hackathon_Kiro\QAvolution
$L = 'c:\Project_Hackathon_Kiro'
cmd /c "node node_modules\typescript\bin\tsc --noEmit > $L\short-tsc.log 2>&1"
"EXIT=$LASTEXITCODE" | Add-Content "$L\short-tsc.log"
cmd /c "npx.cmd jest --watchAll=false confluenceFolderUrl confluence > $L\short-targeted.log 2>&1"
"EXIT=$LASTEXITCODE" | Add-Content "$L\short-targeted.log"
cmd /c "npx.cmd jest --watchAll=false > $L\short-full.log 2>&1"
"EXIT=$LASTEXITCODE" | Add-Content "$L\short-full.log"
