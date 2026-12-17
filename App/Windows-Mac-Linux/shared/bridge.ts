import type { ActionResult, AudioStatus, AudioTestResult, BootstrapState, OverlayPayload, OverlayProgress, SessionResult, SessionSnapshot, SettingsUpdateResult, ShieldStatus } from './protocol'
import type { Settings } from './shortcut'

export interface ByteBreezeBridge {
  getBootstrap(): Promise<BootstrapState>
  updateSettings(patch: Partial<Settings>): Promise<SettingsUpdateResult>
  startSession(): Promise<ActionResult>
  onSessionState(listener: (state: SessionSnapshot) => void): () => void
  onSessionResult(listener: (result: SessionResult) => void): () => void
  notifyAudioStopped(): void
  checkShield(): Promise<ShieldStatus>
  requestShieldPermission(): Promise<ActionResult>
  checkAudio(): Promise<AudioStatus>
  enableAudio(): Promise<AudioTestResult>
  minimizeWindow(): void
  closeWindow(): void
  overlayReady(): void
  onOverlayState(listener: (state: OverlayPayload) => void): () => void
  onOverlayProgress(listener: (progress: OverlayProgress) => void): () => void
  onOverlayFinish(listener: (reason: string) => void): () => void
}
