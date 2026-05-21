const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const ignored = new Set(['node_modules', '.git', 'coverage', 'dist', 'data']);
const forbidden = [];

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name)) {
      continue;
    }

    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
      continue;
    }

    if (/\.(ts|tsx)$/.test(entry.name)) {
      forbidden.push(path.relative(root, fullPath));
    }
  }
}

walk(root);

if (forbidden.length > 0) {
  console.error(`TypeScript source files are not allowed in this submission:\n${forbidden.join('\n')}`);
  process.exit(1);
}

console.warn('Build check passed: JavaScript-only source tree.');
