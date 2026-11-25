import { tryCreateAceAdapter } from './editor-adapters/ace-adapter';
import { tryCreateCodeMirrorAdapter } from './editor-adapters/codemirror-adapter';
import { tryCreateContenteditableAdapter } from './editor-adapters/contenteditable-adapter';
import { tryCreateInputAdapter } from './editor-adapters/generic-adapter';
import { tryCreateMonacoAdapter } from './editor-adapters/monaco-adapter';
import { tryCreateTextareaAdapter } from './editor-adapters/textarea-adapter';
import { tryCreateWebMksAdapter } from './editor-adapters/webmks-adapter';
import { tryCreateXtermAdapter } from './editor-adapters/xterm-adapter';
import type { InputAdapter, OutputAdapter } from './editor-adapters/types';

export interface DetectedTarget {
  input: InputAdapter | null;
  output: OutputAdapter | null;
  adapterId: string;
  canType: boolean;
  canReadOutput: boolean;
  needsDebugger: boolean;
  verified: boolean;
  details: string;
  element: Element | null;
}

function activeElement(win: Window): Element | null {
  const el = win.document.activeElement;
  if (!el || el === win.document.body || el === win.document.documentElement) {
    return null;
  }
  return el;
}

export function detectTarget(win: Window = window): DetectedTarget {
  const webmks = tryCreateWebMksAdapter(win);
  if (webmks.adapter) {
    return {
      input: webmks.adapter,
      output: webmks.adapter,
      adapterId: 'webmks',
      canType: true,
      canReadOutput: false,
      needsDebugger: false,
      verified: true,
      details: webmks.details,
      element: win.document.querySelector('canvas') ,
    };
  }
  if (webmks.detected && webmks.needsDebugger) {
    return {
      input: null,
      output: null,
      adapterId: 'webmks',
      canType: false,
      canReadOutput: false,
      needsDebugger: true,
      verified: false,
      details: webmks.details,
      element: win.document.querySelector('canvas'),
    };
  }

  const xterm = tryCreateXtermAdapter(win);
  if (xterm) {
    return {
      input: xterm,
      output: xterm,
      adapterId: 'xterm',
      canType: true,
      canReadOutput: xterm.supportsLiveCapture(),
      needsDebugger: false,
      verified: xterm.verified(),
      details: 'xterm.js terminal detected',
      element: win.document.querySelector('.xterm'),
    };
  }

  const monaco = tryCreateMonacoAdapter(win);
  if (monaco) {
    return {
      input: monaco,
      output: monaco,
      adapterId: 'monaco',
      canType: true,
      canReadOutput: true,
      needsDebugger: false,
      verified: monaco.verified(),
      details: 'Monaco editor detected',
      element: win.document.querySelector('.monaco-editor'),
    };
  }

  const cm = tryCreateCodeMirrorAdapter(win);
  if (cm) {
    return {
      input: cm,
      output: cm,
      adapterId: 'codemirror',
      canType: true,
      canReadOutput: true,
      needsDebugger: false,
      verified: cm.verified(),
      details: 'CodeMirror detected',
      element: win.document.querySelector('.CodeMirror, .cm-editor'),
    };
  }

  const ace = tryCreateAceAdapter(win);
  if (ace) {
    return {
      input: ace,
      output: ace,
      adapterId: 'ace',
      canType: true,
      canReadOutput: true,
      needsDebugger: false,
      verified: ace.verified(),
      details: 'Ace editor detected',
      element: win.document.querySelector('.ace_editor'),
    };
  }

  const focused = activeElement(win);
  const textarea = tryCreateTextareaAdapter(focused);
  if (textarea) {
    return {
      input: textarea,
      output: textarea,
      adapterId: 'textarea',
      canType: textarea.verified(),
      canReadOutput: true,
      needsDebugger: false,
      verified: textarea.verified(),
      details: 'Focused textarea',
      element: focused,
    };
  }

  const input = tryCreateInputAdapter(focused);
  if (input) {
    return {
      input,
      output: null,
      adapterId: 'input',
      canType: input.verified(),
      canReadOutput: false,
      needsDebugger: false,
      verified: input.verified(),
      details: 'Focused input element',
      element: focused,
    };
  }

  const ce = tryCreateContenteditableAdapter(focused);
  if (ce) {
    return {
      input: ce,
      output: ce,
      adapterId: 'contenteditable',
      canType: ce.verified(),
      canReadOutput: true,
      needsDebugger: false,
      verified: ce.verified(),
      details: 'Focused contenteditable',
      element: focused,
    };
  }

  // Fallback: first editable on page
  const firstTa = win.document.querySelector('textarea');
  if (firstTa) {
    const adapter = tryCreateTextareaAdapter(firstTa)!;
    return {
      input: adapter,
      output: adapter,
      adapterId: 'textarea',
      canType: adapter.verified(),
      canReadOutput: true,
      needsDebugger: false,
      verified: adapter.verified(),
      details: 'First textarea on page (not focused)',
      element: firstTa,
    };
  }

  return {
    input: null,
    output: null,
    adapterId: 'none',
    canType: false,
    canReadOutput: false,
    needsDebugger: false,
    verified: false,
    details: 'No compatible input target found',
    element: null,
  };
}
