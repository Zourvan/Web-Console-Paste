import {
  existsSync,
  mkdirSync,
  rmSync,
  readdirSync,
  statSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { platform } from 'node:os';
import { deflateRawSync } from 'node:zlib';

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

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}

/** Chrome-compatible ZIP: store small files, deflate large ones, correct CRC. */
function createZipNode(files, baseDir) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const filePath of files) {
    const data = readFileSync(filePath);
    const name = relative(baseDir, filePath).split(sep).join('/');
    const nameBuf = Buffer.from(name, 'utf8');
    // Prefer STORE for tiny JSON/assets — Chrome's unzipper is picky about deflate.
    const compressed = data.length > 512 ? deflateRawSync(data, { level: 6 }) : data;
    const useStore = compressed === data || compressed.length >= data.length;
    const payload = useStore ? data : compressed;
    const method = useStore ? 0 : 8;
    const checksum = crc32(data);
    const localHeader = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0x0800), // UTF-8
      u16(method),
      u16(0),
      u16(0),
      u32(checksum),
      u32(payload.length),
      u32(data.length),
      u16(nameBuf.length),
      u16(0),
      nameBuf,
    ]);
    const local = Buffer.concat([localHeader, payload]);
    localParts.push(local);

    centralParts.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        u16(20),
        u16(0x0800),
        u16(method),
        u16(0),
        u16(0),
        u32(checksum),
        u32(payload.length),
        u32(data.length),
        u16(nameBuf.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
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
      u32(0x06054b50),
      u16(0),
      u16(0),
      u16(files.length),
      u16(files.length),
      u32(centralDir.length),
      u32(offset),
      u16(0),
    ]),
  ]);
}

function packWithDotNet() {
  if (platform() !== 'win32') return false;
  const ps = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dist = '${distDir.replace(/'/g, "''")}'
$zip = '${zipPath.replace(/'/g, "''")}'
if (Test-Path $zip) { Remove-Item -Force $zip }
[System.IO.Compression.ZipFile]::CreateFromDirectory($dist, $zip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
if (-not (Test-Path $zip)) { throw 'zip not created' }
`;
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      stdio: 'pipe',
    });
    return existsSync(zipPath);
  } catch {
    return false;
  }
}

const files = listFiles(distDir);
if (files.length === 0) {
  console.error('dist/ is empty.');
  process.exit(1);
}

if (!packWithDotNet()) {
  writeFileSync(zipPath, createZipNode(files, distDir));
}

// Sanity: manifest must be at zip root (not nested under a folder).
const probe = readFileSync(zipPath);
if (!probe.includes(Buffer.from('manifest.json'))) {
  console.error('Pack failed: manifest.json not found inside zip.');
  process.exit(1);
}

const sizeKb = Math.round(statSync(zipPath).size / 1024);
console.log(`Packed extension → release/${zipName} (${sizeKb} KB)`);
console.log('');
console.log('Chrome Web Store: upload this zip.');
console.log('chrome://extensions → Pack extension: choose the dist/ folder (not the zip).');
console.log('Load unpacked: select dist/');
