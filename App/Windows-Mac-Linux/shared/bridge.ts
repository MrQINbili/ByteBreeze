import type { ActionResult, AudioStatus, AudioTestResult, BootstrapState, OverlayPayload, OverlayProgress, SessionResult, SessionSnapshot, SettingsUpdateResult, ShieldStatus } from './protocol'
import type { CleaningMode } from './cleaning-modes'
import type { Settings } from './shortcut'

export interface ByteBreezeBridge {
  getBootstrap(): Promise<BootstrapState>
  updateSettings(patch: Partial<Settings>): Promise<SettingsUpdateResult>
  startSession(mode: CleaningMode): Promise<ActionResult>
  stopSession(): Promise<ActionResult>
  onSessionState(listener: (state: SessionSnapshot) => void): () => void
  onSessionProgress(listener: (progress: OverlayProgress) => void): () => void
  onSessionResult(listener: (result: SessionResult) => void): () => void
  notifyAudioStopped(): void
  checkShield(): Promise<ShieldStatus>
  requestShieldPermission(): Promise<ActionResult>
  checkAudio(): Promise<AudioStatus>
  enableAudio(): Promise<AudioTestResult>
  minimizeWindow(): void
  closeWindow(): void
  overlayReady(): void
  dismissOverlay(): void
  onOverlayState(listener: (state: OverlayPayload) => void): () => void
  onOverlayProgress(listener: (progress: OverlayProgress) => void): () => void
  onOverlayFinish(listener: (reason: string) => void): () => void
}
