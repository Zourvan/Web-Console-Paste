# Web Console Paste

Production-oriented Chrome Extension (Manifest V3) for typing text into web consoles and editors where normal clipboard paste fails — including generic inputs, terminals, Monaco/CodeMirror/Ace, and VMware WebMKS (with Chrome Debugger fallback).

## Features

- Persistent **Chrome Side Panel** UI (not a popup)
- Character-by-character typing with CPS/WPM, presets, pause/resume/stop
- Script Mode with explicit Enter confirmation
- Keyboard layouts: US, UK, DE, FR, ES, IT, FA
- Adapter-based targets: input, textarea, contenteditable, xterm.js, Monaco, CodeMirror, Ace, WebMKS
- Optional Chrome Debugger Protocol key injection
- Snippet library (local storage)
- Bidirectional **OUTPUT** tab: capture, copy, download
- Bilingual UI: English + فارسی (RTL)

## Privacy

- Never transmits typed text or captured output to external servers
- Does not collect browsing history
- Does not auto-store passwords or editor/output content
- Persists only settings and explicitly saved snippets

## Requirements

- Google Chrome (recent) with Developer Mode for unpacked installs
- Node.js 20+ for building

## Development

```bash
npm install
npm run icons
npm run dev
```

Then open `chrome://extensions` → Enable Developer Mode → **Load unpacked** → select the `dist/` folder (CRXJS/Vite writes there during `dev`/`build`).

```bash
npm test
npm run build
npm run pack
```

`npm run pack` builds the extension and writes `release/web-console-paste-v{version}.zip` (ready for Chrome Web Store upload).

## Install (production build)

1. `npm install && npm run icons && npm run build`
2. Chrome → Extensions → Developer Mode → **Load unpacked**
3. Select the `dist/` directory
4. Click the extension icon (or press **Ctrl+Shift+Y**) to open the side panel

## Local test page

Open [`test-page/index.html`](test-page/index.html) in Chrome, focus a field, then Start typing from the side panel.

## Manual VMware WebMKS checklist

1. Open a vSphere / ESXi web console
2. Confirm Side Panel target shows `webmks` (API verified) or `needs debugger`
3. If API verified: Start typing without debugger
4. If API unavailable: click **Attach Debugger**, confirm Chrome’s banner, then Start
5. Verify multiline scripts, special characters, and Stop/Detach cleanup
6. OUTPUT capture should report **Capture Unsupported** for pure framebuffer consoles (expected)

## Shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+Shift+Y | Open side panel |
| Ctrl+Shift+U | Start typing |
| Ctrl+Shift+X / Escape (in panel) | Stop typing |

Customize under `chrome://extensions/shortcuts`.

## Project layout

See `src/` — `background/`, `sidepanel/`, `content/`, `engines/`, `options/`, `shared/`.

## License

Proprietary — Zourvan. Independent implementation; not affiliated with TypeThru or Console Paste for vSphere.
