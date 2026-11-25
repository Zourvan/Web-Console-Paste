import { existsSync, mkdirSync, rmSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { platform } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const distDir = join(root, 'dist');
const releaseDir = join(root, 'release');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const zipName = `web-console-paste-v${version}.zip`;
const zipPath = join(releaseDir, zipName);

if (!existsSync(distDir) || !existsSync(join(distDir, 'manifest.json'))) {
  console.error('dist/ is missing or incomplete. Run `npm run build` first.');
  process.exit(1);
}

mkdirSync(releaseDir, { recursive: true });
if (existsSync(zipPath)) rmSync(zipPath);

const entries = readdirSync(distDir);
if (entries.length === 0) {
  console.error('dist/ is empty.');
  process.exit(1);
}

if (platform() === 'win32') {
  const distGlob = join(distDir, '*');
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Compress-Archive -Path '${distGlob.replace(/'/g, "''")}' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
    ],
    { stdio: 'inherit' },
  );
} else {
  execFileSync('zip', ['-r', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });
}

const sizeKb = Math.round(statSync(zipPath).size / 1024);
console.log(`Packed extension → release/${zipName} (${sizeKb} KB)`);
console.log('Upload this zip to Chrome Web Store, or distribute for sideload.');
