const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'submission.zip');

if (fs.existsSync(output)) {
  fs.unlinkSync(output);
}

const excluded = [
  'node_modules/*',
  'coverage/*',
  'dist/*',
  'data/*',
  '.git/*',
  '*.sqlite',
  '*.sqlite-shm',
  '*.sqlite-wal',
  '*.db',
  '*.log',
  '.env',
  'submission.zip'
];

const sevenZip = process.platform === 'win32' ? 'tar' : 'zip';

if (sevenZip === 'tar') {
  execFileSync('tar', ['-a', '-c', '-f', output, ...fs.readdirSync(root).filter((name) => !excluded.some((pattern) => pattern.replace('/*', '') === name))], {
    cwd: root,
    stdio: 'inherit'
  });
} else {
  execFileSync('zip', ['-r', output, '.', ...excluded.flatMap((item) => ['-x', item])], {
    cwd: root,
    stdio: 'inherit'
  });
}

const sizeMb = fs.statSync(output).size / 1024 / 1024;
if (sizeMb >= 50) {
  console.error(`submission.zip is ${sizeMb.toFixed(2)} MB, which exceeds the 50 MB limit.`);
  process.exit(1);
}

console.warn(`Created submission.zip (${sizeMb.toFixed(2)} MB).`);
