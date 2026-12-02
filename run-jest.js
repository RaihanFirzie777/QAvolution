const { spawn } = require('child_process');
const path = require('path');

process.chdir(path.join(__dirname, 'QAvolution'));

const jest = spawn('npx', ['jest', '--ci', 'src/utils/__tests__/scenarioImport.properties.test.ts'], {
  stdio: 'inherit',
  shell: true,
});

jest.on('close', (code) => {
  process.exit(code);
});
