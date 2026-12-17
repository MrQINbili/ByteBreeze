import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLEANING_DURATION_MS, DEFAULT_SHORTCUT, HOLD_DURATION_MS } from '../../App/Windows-Mac-Linux/shared/constants'
import { buildCleaningSchedule, getMixConfig, MAX_CLEANING_HZ, MIN_CLEANING_HZ } from '../../App/Windows-Mac-Linux/shared/audio-schedule'
import { parseShieldEvent } from '../../App/Windows-Mac-Linux/shared/protocol'
import { ALLOWED_SHORTCUT_TOKENS, isAllowedShortcutToken, mergeSettings, validateSettings, validateShortcut, cloneDefaultSettings } from '../../App/Windows-Mac-Linux/shared/shortcut'
import { shortcutLabel, shortcutText } from '../../App/Windows-Mac-Linux/shared/tokens'
import { SettingsStore } from '../../App/Windows-Mac-Linux/main/settings-store'
import { deriveCleaningMode, parseCleaningMode } from '../../App/Windows-Mac-Linux/shared/cleaning-modes'

describe('settings validation', () => {
  it('uses a two-second hold confirmation and fifteen-second cleaning cycle', () => {
    expect(HOLD_DURATION_MS).toBe(2000)
    expect(CLEANING_DURATION_MS).toBe(15000)
  })

  it('accepts the default and custom combinations', () => {
    expect(validateSettings({ speakerCount: 2, shortcut: [...DEFAULT_SHORTCUT] }).ok).toBe(true)
    expect(validateSettings({ speakerCount: 1, shortcut: ['Space'] }).ok).toBe(true)
    expect(validateSettings({ speakerCount: 3, shortcut: ['ControlLeft', 'AltLeft', 'KeyK'] }).ok).toBe(true)
  })

  it('rejects invalid counts, duplicate keys, oversized shortcuts and unknown tokens', () => {
    expect(validateSettings({ speakerCount: 0, shortcut: ['Space'] }).ok).toBe(false)
    expect(validateSettings({ speakerCount: 4, shortcut: ['Space'] }).ok).toBe(false)
    expect(validateSettings({ speakerCount: 2, shortcut: ['ShiftLeft', 'ShiftLeft'] }).ok).toBe(false)
    expect(validateSettings({ speakerCount: 2, shortcut: ['KeyA', 'KeyB', 'KeyC', 'KeyD'] }).ok).toBe(false)
    expect(validateSettings({ speakerCount: 2, shortcut: ['Escape'] }).ok).toBe(false)
    expect(validateShortcut([]).ok).toBe(false)
    expect(validateShortcut(['VolumeUp']).ok).toBe(false)
  })

  it('merges a partial patch without dropping existing settings', () => {
    const current = { speakerCount: 3, shortcut: ['ControlLeft', 'Space'] }
    const merged = mergeSettings(current, { speakerCount: 1 })
    expect(merged).toEqual({ ok: true, value: { speakerCount: 1, shortcut: ['ControlLeft', 'Space'] } })
  })

  it('keeps defaults isolated between clones and exposes all required tokens', () => {
    const first = cloneDefaultSettings()
    first.shortcut.push('KeyA')
    expect(cloneDefaultSettings().shortcut).toEqual([...DEFAULT_SHORTCUT])
    expect(ALLOWED_SHORTCUT_TOKENS).toContain('ShiftLeft')
    expect(ALLOWED_SHORTCUT_TOKENS).toContain('ShiftRight')
    expect(isAllowedShortcutToken('F12')).toBe(true)
    expect(isAllowedShortcutToken('Escape')).toBe(false)
  })
})

describe('shortcut labels', () => {
  it('renders platform-aware labels and default summary', () => {
    expect(shortcutLabel('ShiftLeft', 'darwin')).toBe('左 Shift')
    expect(shortcutLabel('AltLeft', 'darwin')).toBe('左 Option')
    expect(shortcutLabel('AltLeft', 'win32')).toBe('左 Alt')
    expect(shortcutLabel('MetaLeft', 'linux')).toBe('左 Super')
    expect(shortcutLabel('Digit7', 'win32')).toBe('7')
    expect(shortcutLabel('KeyQ', 'linux')).toBe('Q')
    expect(shortcutText(['ShiftLeft', 'ShiftRight'], 'win32')).toBe('左 Shift + 右 Shift')
  })
})

describe('cleaning mode rules', () => {
  it('keeps sound cleaning exclusive and allows keyboard with screen', () => {
    expect(deriveCleaningMode(['sound'])).toBe('sound')
    expect(deriveCleaningMode(['keyboard'])).toBe('keyboard')
    expect(deriveCleaningMode(['screen'])).toBe('screen')
    expect(deriveCleaningMode(['keyboard', 'screen'])).toBe('keyboard-screen')
    expect(deriveCleaningMode(['sound', 'keyboard'])).toBeNull()
    expect(deriveCleaningMode(['sound', 'screen'])).toBeNull()
    expect(deriveCleaningMode(['sound', 'keyboard', 'screen'])).toBeNull()
    expect(deriveCleaningMode([])).toBeNull()
    expect(parseCleaningMode('keyboard-screen')).toBe('keyboard-screen')
    expect(parseCleaningMode('sound+keyboard')).toBeNull()
  })
})

describe('cleaning audio schedule', () => {
  it('builds a 15 second pulse schedule with bounded low frequencies and clean edges', () => {
    const schedule = buildCleaningSchedule()
    expect(schedule.durationSeconds).toBe(CLEANING_DURATION_MS / 1000)
    expect(schedule.points).toHaveLength(1501)
    expect(schedule.points[0].amplitude).toBe(0)
    expect(schedule.points[schedule.points.length - 1].amplitude).toBe(0)
    expect(Math.max(...schedule.points.map((point) => point.amplitude))).toBeGreaterThan(0.8)
    for (const point of schedule.points) {
      expect(point.frequency).toBeGreaterThanOrEqual(MIN_CLEANING_HZ)
      expect(point.frequency).toBeLessThanOrEqual(MAX_CLEANING_HZ)
      expect(point.amplitude).toBeGreaterThanOrEqual(0)
      expect(point.amplitude).toBeLessThanOrEqual(1)
    }
  })

  it('maps one, two and three speakers to distinct non-clipping stereo mixes', () => {
    const one = getMixConfig(1)
    const two = getMixConfig(2)
    const three = getMixConfig(3)
    expect(one.lanes).toHaveLength(1)
    expect(two.lanes).toHaveLength(2)
    expect(three.lanes).toHaveLength(3)
    expect(two.lanes[0].pan).toBeLessThan(0)
    expect(two.lanes[1].pan).toBeGreaterThan(0)
    expect(three.lanes[1].pan).toBe(0)
    for (const mix of [one, two, three]) {
      expect(mix.master).toBeLessThan(0.4)
      for (const lane of mix.lanes) expect(Math.abs(lane.pan)).toBeLessThanOrEqual(1)
    }
    expect(three.master).toBeGreaterThan(two.master)
    expect(two.master).toBeGreaterThan(one.master)
  })
})

describe('shield protocol parsing', () => {
  it('parses valid events and ignores malformed lines', () => {
    expect(parseShieldEvent('{"type":"ready"}')).toEqual({ type: 'ready' })
    expect(parseShieldEvent('{"type":"unlocked"}')).toEqual({ type: 'unlocked' })
    expect(parseShieldEvent('{"type":"permission","granted":false,"message":"no"}')).toEqual({ type: 'permission', granted: false, message: 'no' })
    expect(parseShieldEvent('{"type":"progress","pressed":["ShiftLeft",3],"remainingMs":2100.5,"holdMs":3000}')).toEqual({ type: 'progress', pressed: ['ShiftLeft'], remainingMs: 2100.5, holdMs: 3000 })
    expect(parseShieldEvent('{"type":"display","ok":false,"message":"x"}')).toEqual({ type: 'display', ok: false, message: 'x' })
    expect(parseShieldEvent('{"type":"audio","available":true,"muted":true,"supported":true,"deviceName":"Speakers"}')).toEqual({ type: 'audio', available: true, muted: true, supported: true, deviceName: 'Speakers', message: undefined })
    expect(parseShieldEvent('{"type":"audio-test","ok":true,"available":true,"muted":false,"silent":true}')).toEqual({ type: 'audio-test', ok: true, available: true, muted: false, silent: true, deviceName: undefined, message: undefined })
    expect(parseShieldEvent('{"type":"audio-test","ok":false,"available":true,"muted":false,"silent":false}')).toEqual({ type: 'audio-test', ok: false, available: true, muted: false, silent: false, deviceName: undefined, message: undefined })
    expect(parseShieldEvent('not json')).toBeNull()
    expect(parseShieldEvent('{"type":"progress"}')).toBeNull()
    expect(parseShieldEvent('{"type":"unknown"}')).toBeNull()
  })
})

describe('settings store', () => {
  it('falls back to defaults for corrupt files and persists validated updates', () => {
    const directory = mkdtempSync(path.join(process.cwd(), '.tmp-settings-'))
    try {
      const file = path.join(directory, 'settings.json')
      writeFileSync(file, '{broken', 'utf8')
      const store = new SettingsStore(file)
      expect(store.get()).toEqual(cloneDefaultSettings())
      const saved = store.update({ speakerCount: 1, shortcut: ['ControlLeft', 'Space'] })
      expect(saved.ok).toBe(true)
      expect(store.get()).toEqual({ speakerCount: 1, shortcut: ['ControlLeft', 'Space'] })
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ speakerCount: 1, shortcut: ['ControlLeft', 'Space'] })
      const rejected = store.update({ speakerCount: 9 })
      expect(rejected.ok).toBe(false)
      expect(store.get().speakerCount).toBe(1)
      expect(existsSync(`${file}.tmp`)).toBe(false)
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
