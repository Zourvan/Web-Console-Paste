import { writeFileSync, mkdirSync, readFileSync, unlinkSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir, platform } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '../src/assets');
mkdirSync(outDir, { recursive: true });

const SIZES = [16, 48, 128];
const EMOJI = '📟';
const MASTER = 256;

function findBrowser() {
  if (platform() !== 'win32') return null;
  const candidates = [
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
    join(process.env.ProgramFiles || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
    join(process.env.ProgramFiles || '', 'Google\\Chrome\\Application\\chrome.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Google\\Chrome\\Application\\chrome.exe'),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

function renderColorEmojiPng(browser, size) {
  const work = join(tmpdir(), `wcp-emoji-icon-${process.pid}`);
  mkdirSync(work, { recursive: true });
  const htmlPath = join(work, 'emoji.html');
  const shotPath = join(work, `emoji-${size}.png`);
  const html = `<!doctype html>
<html><head><meta charset="utf-8" />
<style>
html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden;background:transparent}
body{display:flex;align-items:center;justify-content:center;
font-family:"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif;
font-size:${Math.round(size * 0.78)}px;line-height:1}
</style></head><body>${EMOJI}</body></html>`;
  writeFileSync(htmlPath, html, 'utf8');
  const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`;
  execFileSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--window-size=${size},${size}`,
      '--default-background-color=00000000',
      `--screenshot=${shotPath}`,
      fileUrl,
    ],
    { stdio: 'pipe' },
  );
  const png = readFileSync(shotPath);
  try {
    rmSync(work, { recursive: true, force: true });
  } catch {
    /* ignore cleanup errors */
  }
  return png;
}

function resizeWithPowerShell(srcPng, size, destPath) {
  const srcTmp = join(tmpdir(), `wcp-src-${process.pid}-${size}.png`);
  writeFileSync(srcTmp, srcPng);
  const ps = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${srcTmp.replace(/'/g, "''")}')
$bmp = New-Object System.Drawing.Bitmap ${size}, ${size}
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.Clear([System.Drawing.Color]::Transparent)
$g.DrawImage($src, 0, 0, ${size}, ${size})
$bmp.Save('${destPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose(); $src.Dispose()
`;
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      stdio: 'pipe',
    });
  } finally {
    try {
      unlinkSync(srcTmp);
    } catch {
      /* ignore */
    }
  }
}

const browser = findBrowser();
if (!browser) {
  console.error('No Edge/Chrome found — cannot render color emoji icons.');
  process.exit(1);
}

const master = renderColorEmojiPng(browser, MASTER);
for (const size of SIZES) {
  const dest = join(outDir, `icon-${size}.png`);
  if (size === MASTER) {
    writeFileSync(dest, master);
  } else {
    resizeWithPowerShell(master, size, dest);
  }
}

console.log('Color emoji icons written to src/assets (📟)');
