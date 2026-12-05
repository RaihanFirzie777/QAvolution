// Sekali pakai: tambahkan task Backend ke .vscode/tasks.json tanpa mengubah task yang ada.
const fs = require('fs');
const file = require('path').join(__dirname, '..', '..', '.vscode', 'tasks.json');
const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
const json = JSON.parse(raw);
const options = {
  cwd: '${workspaceFolder}\\backend',
  env: { PATH: 'C:\\Users\\90187245\\nodejs\\node-v22.23.4-win-x64;${env:PATH}' },
};
const add = [
  { label: 'Backend: dev server', type: 'shell', command: 'npm.cmd run dev', options, isBackground: true, problemMatcher: [] },
  { label: 'Backend: tests', type: 'shell', command: 'npm.cmd test', options, group: 'test', problemMatcher: [] },
  { label: 'Backend: typecheck', type: 'shell', command: 'npm.cmd run typecheck', options, problemMatcher: '$tsc' },
];
for (const t of add) if (!json.tasks.some((x) => x.label === t.label)) json.tasks.push(t);
fs.writeFileSync(file, JSON.stringify(json, null, 4) + '\n');
console.log('tasks:', json.tasks.map((t) => t.label).join(' | '));
