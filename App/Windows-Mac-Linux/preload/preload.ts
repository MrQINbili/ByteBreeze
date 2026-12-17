import { contextBridge, ipcRenderer } from 'electron'
import type { ActionResult, AudioStatus, AudioTestResult, BootstrapState, OverlayPayload, OverlayProgress, SessionResult, SessionSnapshot, SettingsUpdateResult, ShieldStatus } from '../shared/protocol'
import type { CleaningMode } from '../shared/cleaning-modes'
import type { Settings } from '../shared/shortcut'

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: Electron.IpcRendererEvent, payload: T) => listener(payload)
  ipcRenderer.on(channel, wrapped)
  return () => ipcRenderer.removeListener(channel, wrapped)
}

contextBridge.exposeInMainWorld('bytebreeze', {
  getBootstrap: () => ipcRenderer.invoke('app:bootstrap') as Promise<BootstrapState>,
  updateSettings: (patch: Partial<Settings>) => ipcRenderer.invoke('settings:update', patch) as Promise<SettingsUpdateResult>,
  startSession: (mode: CleaningMode) => ipcRenderer.invoke('session:start', mode) as Promise<ActionResult>,
  stopSession: () => ipcRenderer.invoke('session:stop') as Promise<ActionResult>,
  onSessionState: (listener: (state: SessionSnapshot) => void) => subscribe('session:state', listener),
  onSessionProgress: (listener: (progress: OverlayProgress) => void) => subscribe('session:progress', listener),
  onSessionResult: (listener: (result: SessionResult) => void) => subscribe('session:result', listener),
  notifyAudioStopped: () => ipcRenderer.send('audio:stopped'),
  checkShield: () => ipcRenderer.invoke('shield:status') as Promise<ShieldStatus>,
  requestShieldPermission: () => ipcRenderer.invoke('shield:request') as Promise<ActionResult>,
  checkAudio: () => ipcRenderer.invoke('audio:check') as Promise<AudioStatus>,
  enableAudio: () => ipcRenderer.invoke('audio:enable') as Promise<AudioTestResult>,
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  overlayReady: () => ipcRenderer.send('overlay:ready'),
  dismissOverlay: () => ipcRenderer.send('overlay:dismiss'),
  onOverlayState: (listener: (state: OverlayPayload) => void) => subscribe('overlay:state', listener),
  onOverlayProgress: (listener: (progress: OverlayProgress) => void) => subscribe('overlay:progress', listener),
  onOverlayFinish: (listener: (reason: string) => void) => subscribe('overlay:finish', listener)
})
