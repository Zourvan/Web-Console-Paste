import {
  existsSync,
  mkdirSync,
  rmSync,
  readdirSync,
  statSync,
  readFileSync,
  writeFileSync,
  cpSync,
  copyFileSync,
} from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { platform, tmpdir } from 'node:os';
import { deflateRawSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const distDir = join(root, 'dist');
const releaseDir = join(root, 'release');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const zipName = `web-console-paste-v${version}.zip`;
const zipPath = join(releaseDir, zipName);
const crxPath = join(releaseDir, `web-console-paste-v${version}.crx`);
const keyPath = join(releaseDir, 'web-console-paste.pem');

/** Chrome Pack fails when the extension root path contains spaces. */
const stageDir = join(tmpdir(), 'wcp-ext');

if (!existsSync(distDir) || !existsSync(join(distDir, 'manifest.json'))) {
  console.error('dist/ is missing or incomplete. Run `npm run build` first.');
  process.exit(1);
}

mkdirSync(releaseDir, { recursive: true });
if (existsSync(zipPath)) rmSync(zipPath);
if (existsSync(crxPath)) rmSync(crxPath);

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...listFiles(full));
    else if (st.isFile()) out.push(full);
  }
  return out;
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
  }
  return ~c >>> 0;
}

function u16(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}

function u32le(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}

function createZipNode(files, baseDir) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const filePath of files) {
    const data = readFileSync(filePath);
    const name = relative(baseDir, filePath).split(sep).join('/');
    const nameBuf = Buffer.from(name, 'utf8');
    const compressed = data.length > 512 ? deflateRawSync(data, { level: 6 }) : data;
    const useStore = compressed === data || compressed.length >= data.length;
    const payload = useStore ? data : compressed;
    const method = useStore ? 0 : 8;
    const checksum = crc32(data);
    const localHeader = Buffer.concat([
      u32le(0x04034b50),
      u16(20),
      u16(0x0800),
      u16(method),
      u16(0),
      u16(0),
      u32le(checksum),
      u32le(payload.length),
      u32le(data.length),
      u16(nameBuf.length),
      u16(0),
      nameBuf,
    ]);
    const local = Buffer.concat([localHeader, payload]);
    localParts.push(local);
    centralParts.push(
      Buffer.concat([
        u32le(0x02014b50),
        u16(20),
        u16(20),
        u16(0x0800),
        u16(method),
        u16(0),
        u16(0),
        u32le(checksum),
        u32le(payload.length),
        u32le(data.length),
        u16(nameBuf.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32le(0),
        u32le(offset),
        nameBuf,
      ]),
    );
    offset += local.length;
  }

  const centralDir = Buffer.concat(centralParts);
  return Buffer.concat([
    ...localParts,
    centralDir,
    Buffer.concat([
      u32le(0x06054b50),
      u16(0),
      u16(0),
      u16(files.length),
      u16(files.length),
      u32le(centralDir.length),
      u32le(offset),
      u16(0),
    ]),
  ]);
}

function packWithDotNet(sourceDir, destZip) {
  if (platform() !== 'win32') return false;
  const ps = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dist = '${sourceDir.replace(/'/g, "''")}'
$zip = '${destZip.replace(/'/g, "''")}'
if (Test-Path $zip) { Remove-Item -Force $zip }
[System.IO.Compression.ZipFile]::CreateFromDirectory($dist, $zip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
if (-not (Test-Path $zip)) { throw 'zip not created' }
`;
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      stdio: 'pipe',
    });
    return existsSync(destZip);
  } catch {
    return false;
  }
}

function findBrowser() {
  if (platform() !== 'win32') return null;
  const candidates = [
    join(process.env['ProgramFiles'] || '', 'Google\\Chrome\\Application\\chrome.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Google\\Chrome\\Application\\chrome.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
    join(process.env.ProgramFiles || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function stageExtension() {
  if (existsSync(stageDir)) rmSync(stageDir, { recursive: true, force: true });
  mkdirSync(stageDir, { recursive: true });
  cpSync(distDir, stageDir, { recursive: true });
  if (!existsSync(join(stageDir, 'manifest.json'))) {
    throw new Error('Staging failed: manifest.json missing');
  }
  if (!existsSync(join(stageDir, 'icons', 'icon-16.png'))) {
    throw new Error('Staging failed: icons/icon-16.png missing — rebuild first');
  }
}

function packCrx() {
  const browser = findBrowser();
  if (!browser) {
    console.warn('Chrome/Edge not found — skipped .crx (zip still created).');
    return false;
  }

  const stagedCrx = `${stageDir}.crx`;
  const stagedPem = `${stageDir}.pem`;
  if (existsSync(stagedCrx)) rmSync(stagedCrx);
  // Reuse project key when present so extension id stays stable.
  if (!existsSync(keyPath) && existsSync(stagedPem)) {
    copyFileSync(stagedPem, keyPath);
  }

  const args = [`--pack-extension=${stageDir}`];
  if (existsSync(keyPath)) args.push(`--pack-extension-key=${keyPath}`);

  try {
    execFileSync(browser, args, { stdio: 'pipe' });
  } catch (err) {
    console.warn('Browser --pack-extension failed:', err?.message || err);
    return false;
  }

  if (!existsSync(stagedCrx)) {
    console.warn('No .crx produced by browser pack.');
    return false;
  }

  copyFileSync(stagedCrx, crxPath);
  if (existsSync(stagedPem) && !existsSync(keyPath)) {
    copyFileSync(stagedPem, keyPath);
  }
  return true;
}

const files = listFiles(distDir);
if (files.length === 0) {
  console.error('dist/ is empty.');
  process.exit(1);
}

stageExtension();

if (!packWithDotNet(stageDir, zipPath)) {
  writeFileSync(zipPath, createZipNode(listFiles(stageDir), stageDir));
}

const crxOk = packCrx();

const sizeKb = Math.round(statSync(zipPath).size / 1024);
console.log(`ZIP → release/${zipName} (${sizeKb} KB)`);
if (crxOk) {
  console.log(`CRX → release/web-console-paste-v${version}.crx`);
  if (existsSync(keyPath)) console.log(`KEY → release/web-console-paste.pem (keep private)`);
}
console.log('');
console.log('chrome://extensions → Pack extension:');
console.log(`  Extension root: ${stageDir}`);
if (existsSync(keyPath)) console.log(`  Private key:    ${keyPath}`);
console.log('(Staged to a path without spaces — required by Chrome pack.)');
