import { defineManifest } from '@crxjs/vite-plugin';
import packageJson from './package.json';

const { version } = packageJson;

export default defineManifest({
  manifest_version: 3,
  name: '📟 Web Console Paste',
  description:
    'Advanced text injection and console typing for web consoles, editors, and vSphere WebMKS.',
  version,
  icons: {
    '16': 'src/assets/icon-16.png',
    '48': 'src/assets/icon-48.png',
    '128': 'src/assets/icon-128.png',
  },
  action: {
    default_title: '📟 Web Console Paste',
    default_icon: {
      '16': 'src/assets/icon-16.png',
      '48': 'src/assets/icon-48.png',
      '128': 'src/assets/icon-128.png',
    },
  },
  side_panel: {
    default_path: 'src/sidepanel/index.html',
  },
  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module',
  },
  options_ui: {
    page: 'src/options/options.html',
    open_in_tab: true,
  },
  permissions: [
    'sidePanel',
    'storage',
    'scripting',
    'tabs',
    'activeTab',
    'commands',
    'debugger',
    'clipboardRead',
    'clipboardWrite',
  ],
  host_permissions: ['<all_urls>'],
  // Tesseract.js needs WebAssembly; MV3 blocks instantiate() without this.
  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
  },
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/content/content-script.ts'],
      run_at: 'document_idle',
      all_frames: true,
    },
  ],
  commands: {
    'toggle-sidepanel': {
      suggested_key: {
        default: 'Ctrl+Shift+Y',
        mac: 'Command+Shift+Y',
      },
      description: 'Open/close TypeBridge side panel',
    },
    'start-typing': {
      suggested_key: {
        default: 'Ctrl+Shift+U',
        mac: 'Command+Shift+U',
      },
      description: 'Start typing',
    },
    'stop-typing': {
      suggested_key: {
        default: 'Ctrl+Shift+X',
        mac: 'Command+Shift+X',
      },
      description: 'Stop typing session',
    },
  },
});
