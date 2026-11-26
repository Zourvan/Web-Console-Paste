# Send on Enter — Design Spec

**Date:** 2026-11-26  
**Status:** Approved for planning  
**Feature:** Checkbox that sends editor content to the target console when Enter is pressed

## Goal

When the user enables **Send on Enter**, pressing `Enter` in the side-panel editor starts typing/sending to the terminal (same as the Send button). `Shift+Enter` inserts a newline. Preference defaults to **on** and persists across sessions.

## Behavior

| Condition | Enter | Shift+Enter |
|-----------|-------|-------------|
| Checkbox ON | Call `startTyping({ sendEnter: true })` (same as Send) | Insert newline |
| Checkbox OFF | Insert newline (current CodeMirror default) | Insert newline |
| Session `running` or `paused` | Do not call `startTyping` (ignore Enter for send); editor content unchanged | Insert newline |

Additional rules:

- Empty editor: same as Send today (toast “Editor is empty”), do not insert a newline when Enter-to-send is ON.
- Preference stored in `AppSettings.sendOnEnter` (boolean), default `true`.
- Changing the checkbox updates settings immediately via existing `SAVE_SETTINGS`.

## UI

- Place a checkbox in **Controls** (`TypingActionBar`), above the Send / Pause / Stop row.
- Label via i18n:
  - EN: `Send on Enter`
  - FA: `ارسال با Enter`
- Optional hint (same label title/tooltip): `Enter sends · Shift+Enter new line` / `Enter ارسال · Shift+Enter خط جدید`.

## Architecture

```
TypingActionBar (checkbox) ──onSendOnEnterChange──► main.ts ──SAVE_SETTINGS──► storage
                                      │
                                      └── editor.setSendOnEnter(enabled)
                                              │
SidePanelEditor keymap: Enter → onEnterSend() when enabled
                        Shift-Enter → insertNewline
```

### Components / files

1. **`src/shared/types.ts`** — add `sendOnEnter: boolean` to `AppSettings`.
2. **`src/shared/validators.ts`** — default `true` in `createDefaultSettings`; coerce boolean in `sanitizeSettings`.
3. **`src/sidepanel/components/TypingActionBar.ts`** — render checkbox; `setSendOnEnter`; handler `onSendOnEnterChange`.
4. **`src/sidepanel/components/Editor.ts`** — Compartment (or reconfigurable keymap) for Enter binding; `setSendOnEnter(enabled)`; callback `onEnterSend`.
5. **`src/sidepanel/main.ts`** — wire settings ↔ checkbox ↔ editor; Enter path calls existing `startTyping({ sendEnter: true })` only when session is idle (or completed/error idle states).
6. **`src/sidepanel/i18n/en.json` / `fa.json`** — new keys under `controls.*`.

Out of scope: options page form (side panel is enough); changing Script Mode Enter settings.

## Error handling

- Reuse existing `startTyping` attach-debugger / empty / capability toasts.
- No new error paths beyond preventing double-start while running/paused.

## Testing (manual)

1. Fresh install / cleared settings: checkbox checked; Enter sends; Shift+Enter adds line.
2. Uncheck: Enter adds line; Send button still works.
3. Reload side panel: checkbox state restored.
4. While typing in progress, Enter does not start another session.
5. Language toggle updates checkbox label.
