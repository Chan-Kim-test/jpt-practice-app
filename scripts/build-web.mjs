#!/usr/bin/env node
/**
 * Copy root web assets into dist/ for Capacitor Android packaging.
 * GitHub Pages serves directly from repository root (main branch /).
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

const FILES = [
  'index.html',
  'basics-n3.js',
  'questions.json',
  'manifest.webmanifest',
  'sw.js',
];

const DIRS = [
  'icons',
  'audio',
  'images',
];

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

let fileCount = 0;
let totalBytes = 0;

function copyFileChecked(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  fileCount++;
  totalBytes += fs.statSync(dest).size;
}

function copyDirRecursive(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(src, dest);
    } else if (entry.isFile()) {
      copyFileChecked(src, dest);
    }
  }
}

for (const file of FILES) {
  const src = path.join(ROOT, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required web asset: ${file}`);
  }
  copyFileChecked(src, path.join(DIST, file));
}

for (const dir of DIRS) {
  const srcDir = path.join(ROOT, dir);
  if (!fs.existsSync(srcDir)) {
    throw new Error(`Missing required asset directory: ${dir}`);
  }
  copyDirRecursive(srcDir, path.join(DIST, dir));
}

const mb = (totalBytes / (1024 * 1024)).toFixed(2);
console.log(`Built dist/ successfully: ${fileCount} files, ${mb} MB`);
