$ErrorActionPreference = 'Continue'
$env:PATH = "C:\Users\90187245\nodejs\node-v22.23.4-win-x64;$env:PATH"
Set-Location "$PSScriptRoot\.."
npm.cmd install express cors helmet express-rate-limit jsonwebtoken zod dotenv typeorm reflect-metadata sql.js pg mysql2 *>&1
npm.cmd install -D typescript@~5.9 tsx jest ts-jest supertest @types/node@22 @types/express @types/cors @types/jsonwebtoken @types/jest @types/supertest *>&1
npm.cmd ls --depth=0 *>&1
Write-Output "INSTALL_DONE"
