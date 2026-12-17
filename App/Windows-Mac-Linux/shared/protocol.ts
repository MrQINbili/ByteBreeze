import type { PlatformName, SpeakerCount, Settings } from './shortcut'
import type { CleaningMode } from './cleaning-modes'

export type SessionPhase = 'idle' | 'preparing' | 'active' | 'finishing'

export interface SessionSnapshot {
  phase: SessionPhase
  mode: CleaningMode | null
  speakerCount: SpeakerCount
  shortcut: string[]
  durationMs: number
  holdMs: number
  startedAt?: number
  endsAt?: number
}

export interface SessionResult {
  kind: 'complete' | 'unlocked' | 'error' | 'cancelled'
  message: string
}

export interface ShieldStatus {
  available: boolean
  needsPermission: boolean
  message?: string
}

export interface AudioStatus {
  available: boolean
  muted: boolean
  supported: boolean
  deviceName?: string
  message?: string
}

export interface AudioTestResult {
  ok: boolean
  available: boolean
  muted: boolean
  silent: boolean
  deviceName?: string
  message?: string
}

export type ShieldEvent =
  | { type: 'ready' }
  | { type: 'permission'; granted: boolean; message?: string }
  | { type: 'progress'; pressed: string[]; remainingMs: number; holdMs: number }
  | { type: 'unlocked' }
  | { type: 'display'; ok: boolean; message?: string }
  | { type: 'audio'; available: boolean; muted: boolean; supported: boolean; deviceName?: string; message?: string }
  | { type: 'audio-test'; ok: boolean; available: boolean; muted: boolean; silent: boolean; deviceName?: string; message?: string }
  | { type: 'error'; message: string }

export function parseShieldEvent(line: string): ShieldEvent | null {
  try {
    const value = JSON.parse(line) as Record<string, unknown>
    if (typeof value !== 'object' || value === null || typeof value.type !== 'string') return null
    if (value.type === 'ready' || value.type === 'unlocked') return { type: value.type }
    if (value.type === 'permission' && typeof value.granted === 'boolean') {
      return { type: 'permission', granted: value.granted, message: typeof value.message === 'string' ? value.message : undefined }
    }
    if (value.type === 'progress' && Array.isArray(value.pressed) && typeof value.remainingMs === 'number' && typeof value.holdMs === 'number') {
      const pressed = value.pressed.filter((token): token is string => typeof token === 'string')
      return { type: 'progress', pressed, remainingMs: value.remainingMs, holdMs: value.holdMs }
    }
    if (value.type === 'display' && typeof value.ok === 'boolean') {
      return { type: 'display', ok: value.ok, message: typeof value.message === 'string' ? value.message : undefined }
    }
    if (value.type === 'audio' && typeof value.available === 'boolean' && typeof value.muted === 'boolean') {
      return {
        type: 'audio',
        available: value.available,
        muted: value.muted,
        supported: typeof value.supported === 'boolean' ? value.supported : true,
        deviceName: typeof value.deviceName === 'string' ? value.deviceName : undefined,
        message: typeof value.message === 'string' ? value.message : undefined
      }
    }
    if (value.type === 'audio-test' && typeof value.ok === 'boolean' && typeof value.available === 'boolean' && typeof value.muted === 'boolean') {
      return {
        type: 'audio-test',
        ok: value.ok,
        available: value.available,
        muted: value.muted,
        silent: value.silent !== false,
        deviceName: typeof value.deviceName === 'string' ? value.deviceName : undefined,
        message: typeof value.message === 'string' ? value.message : undefined
      }
    }
    if (value.type === 'error' && typeof value.message === 'string') return { type: 'error', message: value.message }
    return null
  } catch {
    return null
  }
}

export interface BootstrapState {
  settings: Settings
  session: SessionSnapshot
  platform: PlatformName
  shield: ShieldStatus
  durationMs: number
  holdMs: number
  version: string
  audioMuted: boolean
  audio: AudioStatus
}

export interface OverlayPayload {
  mode: 'screen' | 'keyboard-screen'
  speakerCount: SpeakerCount
  shortcut: string[]
  holdMs: number
  durationMs: number
  startedAt: number
  endsAt: number
  platform: PlatformName
  primary: boolean
}

export interface OverlayProgress {
  pressed: string[]
  remainingMs: number
  holdMs: number
}

export interface ActionResult {
  ok: boolean
  message?: string
}

export interface SettingsUpdateResult extends ActionResult {
  settings?: Settings
}

export interface DisplayResult {
  ok: boolean
  message?: string
}

export const IPC = {
  bootstrap: 'app:bootstrap',
  updateSettings: 'settings:update',
  startSession: 'session:start',
  sessionState: 'session:state',
  sessionResult: 'session:result',
  sessionProgress: 'session:progress',
  sessionStop: 'session:stop',
  audioStopped: 'audio:stopped',
  audioCheck: 'audio:check',
  audioEnable: 'audio:enable',
  shieldStatus: 'shield:status',
  shieldRequest: 'shield:request',
  overlayState: 'overlay:state',
  overlayProgress: 'overlay:progress',
  overlayFinish: 'overlay:finish',
  overlayReady: 'overlay:ready',
  overlayDismiss: 'overlay:dismiss',
  windowMinimize: 'window:minimize',
  windowClose: 'window:close'
} as const
