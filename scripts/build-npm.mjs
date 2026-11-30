import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = join(ROOT, 'node_modules', 'tdesign-miniprogram');
const SRC = join(PKG, 'miniprogram_dist');
const DEST = join(ROOT, 'miniprogram', 'miniprogram_npm', 'tdesign-miniprogram');

if (!existsSync(SRC)) {
  console.error('[build-npm] missing ' + SRC + ', run npm install first');
  process.exit(1);
}

rmSync(DEST, { recursive: true, force: true });
mkdirSync(dirname(DEST), { recursive: true });
cpSync(SRC, DEST, { recursive: true });

function measure(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = measure(full);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(full).size;
    }
  }
  return { files, bytes };
}

const pkg = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'));
const m = measure(DEST);
console.log('[build-npm] tdesign-miniprogram@' + pkg.version + ' -> miniprogram/miniprogram_npm/tdesign-miniprogram');
console.log('[build-npm] files ' + m.files + ', bytes ' + m.bytes);
