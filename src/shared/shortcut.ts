import { ALLOWED_SHORTCUT_TOKENS, isShortcutToken } from './tokens'
import { DEFAULT_SETTINGS, MAX_SHORTCUT_KEYS } from './constants'

export type PlatformName = 'darwin' | 'win32' | 'linux'
export type SpeakerCount = 1 | 2 | 3

export interface Settings {
  speakerCount: SpeakerCount
  shortcut: string[]
}

export type ValidationResult =
  | { ok: true; value: Settings }
  | { ok: false; message: string }

export function normalizePlatform(value: string): PlatformName {
  if (value === 'darwin' || value === 'win32' || value === 'linux') return value
  return 'linux'
}

export function validateShortcut(value: unknown): { ok: true; value: string[] } | { ok: false; message: string } {
  if (!Array.isArray(value)) return { ok: false, message: '快捷键格式无效' }
  if (value.length < 1 || value.length > MAX_SHORTCUT_KEYS) return { ok: false, message: '请选择 1 至 3 个按键' }
  const keys: string[] = []
  for (const key of value) {
    if (typeof key !== 'string' || !isShortcutToken(key)) return { ok: false, message: '包含不支持的按键' }
    if (keys.includes(key)) return { ok: false, message: '快捷键不能包含重复按键' }
    keys.push(key)
  }
  return { ok: true, value: keys }
}

export function validateSettings(value: unknown): ValidationResult {
  if (typeof value !== 'object' || value === null) return { ok: false, message: '设置格式无效' }
  const candidate = value as Record<string, unknown>
  const count = candidate.speakerCount
  if (count !== 1 && count !== 2 && count !== 3) return { ok: false, message: '扬声器数量只能是 1、2 或 3' }
  const shortcut = validateShortcut(candidate.shortcut)
  if (!shortcut.ok) return shortcut
  return { ok: true, value: { speakerCount: count, shortcut: shortcut.value } }
}

export function cloneDefaultSettings(): Settings {
  return { speakerCount: DEFAULT_SETTINGS.speakerCount as SpeakerCount, shortcut: [...DEFAULT_SETTINGS.shortcut] }
}

export function mergeSettings(current: Settings, patch: unknown): ValidationResult {
  if (typeof patch !== 'object' || patch === null) return { ok: false, message: '设置格式无效' }
  const incoming = patch as Record<string, unknown>
  return validateSettings({
    speakerCount: incoming.speakerCount ?? current.speakerCount,
    shortcut: incoming.shortcut ?? current.shortcut
  })
}

export function isAllowedShortcutToken(token: string): boolean {
  return isShortcutToken(token)
}

export { ALLOWED_SHORTCUT_TOKENS }
