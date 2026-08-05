const fs = require('fs');
const path = require('path');

const roots = ['src', 'scripts', 'docs'];
const extensions = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.sql', '.sh', '.yml', '.yaml', '.env', '.env.example', '.txt',
]);

const badBytePatterns = [
  [0xc3, 0x83, 0xc2],
  [0xc3, 0xa0],
  [0xe2, 0x80, 0x9a, 0xe2, 0x80, 0x99],
  [0xef, 0xbf, 0xbd],
];

function walk(dir, out) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') {
        continue;
      }
      walk(path.join(dir, entry.name), out);
      continue;
    }

    if (!extensions.has(path.extname(entry.name).toLowerCase())) {
      continue;
    }

    out.push(path.join(dir, entry.name));
  }
}

function hasBadPattern(buffer, pattern) {
  for (let i = 0; i <= buffer.length - pattern.length; i++) {
    let found = true;
    for (let j = 0; j < pattern.length; j++) {
      if (buffer[i + j] !== pattern[j]) {
        found = false;
        break;
      }
    }
    if (found) return true;
  }
  return false;
}

const files = [];
for (const root of roots) {
  if (fs.existsSync(root)) walk(root, files);
}

let invalidCount = 0;
for (const file of files) {
  const buffer = fs.readFileSync(file);
  for (const pattern of badBytePatterns) {
    if (hasBadPattern(buffer, pattern)) {
      invalidCount++;
      console.log(`${file} -> pattern_corrompue`);
      break;
    }
  }
}

if (invalidCount > 0) {
  console.error(`UTF-8 controle: ${invalidCount} fichier(s) suspect(s).`);
  process.exitCode = 1;
} else {
  console.log('UTF-8 controle: OK');
}
