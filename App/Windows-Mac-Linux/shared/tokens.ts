export const ALLOWED_SHORTCUT_TOKENS = [
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'KeyA',
  'KeyB',
  'KeyC',
  'KeyD',
  'KeyE',
  'KeyF',
  'KeyG',
  'KeyH',
  'KeyI',
  'KeyJ',
  'KeyK',
  'KeyL',
  'KeyM',
  'KeyN',
  'KeyO',
  'KeyP',
  'KeyQ',
  'KeyR',
  'KeyS',
  'KeyT',
  'KeyU',
  'KeyV',
  'KeyW',
  'KeyX',
  'KeyY',
  'KeyZ',
  'Digit0',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
  'Space',
  'Enter',
  'Tab',
  'Backspace',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Minus',
  'Equal',
  'BracketLeft',
  'BracketRight',
  'Backslash',
  'Semicolon',
  'Quote',
  'Comma',
  'Period',
  'Slash',
  'Backquote',
] as const

const TOKEN_SET = new Set<string>(ALLOWED_SHORTCUT_TOKENS)

export function isShortcutToken(value: string): boolean {
  return TOKEN_SET.has(value)
}

const SPECIAL_LABELS: Record<string, string> = {
  Space: '空格',
  Enter: '回车',
  Tab: 'Tab',
  Backspace: '退格',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`'
}

export function shortcutLabel(token: string, platform: 'darwin' | 'win32' | 'linux'): string {
  if (token === 'ShiftLeft') return '左 Shift'
  if (token === 'ShiftRight') return '右 Shift'
  if (token === 'ControlLeft') return '左 Ctrl'
  if (token === 'ControlRight') return '右 Ctrl'
  if (token === 'AltLeft') return platform === 'darwin' ? '左 Option' : '左 Alt'
  if (token === 'AltRight') return platform === 'darwin' ? '右 Option' : '右 Alt'
  if (token === 'MetaLeft') return platform === 'darwin' ? '左 Command' : platform === 'win32' ? '左 Win' : '左 Super'
  if (token === 'MetaRight') return platform === 'darwin' ? '右 Command' : platform === 'win32' ? '右 Win' : '右 Super'
  if (token.startsWith('Key')) return token.slice(3)
  if (token.startsWith('Digit')) return token.slice(5)
  if (/^F([1-9]|1[0-2])$/.test(token)) return token
  return SPECIAL_LABELS[token] ?? token
}

export function shortcutText(tokens: string[], platform: 'darwin' | 'win32' | 'linux'): string {
  return tokens.map((token) => shortcutLabel(token, platform)).join(' + ')
}
