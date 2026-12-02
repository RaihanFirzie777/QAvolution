const { execSync } = require('child_process');

try {
  const output = execSync('node ./node_modules/jest/bin/jest.js src/utils/__tests__/confluenceBody.deviceRows.test.ts --no-coverage', {
    cwd: 'c:\\Project_Hackathon_Kiro\\QAvolution',
    encoding: 'utf8',
    stdio: 'pipe'
  });
  console.log(output);
} catch (err) {
  console.log('STDOUT:', err.stdout);
  console.log('STDERR:', err.stderr);
  console.log('EXIT CODE:', err.status);
}
