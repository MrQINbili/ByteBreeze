import { BrowserWindow, screen } from 'electron'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { CLEANING_DURATION_MS, HOLD_DURATION_MS } from '../shared/constants'
import { IPC, type ActionResult, type OverlayPayload, type OverlayProgress, type SessionResult, type SessionSnapshot } from '../shared/protocol'
import { parseCleaningMode, modeUsesKeyboard, modeUsesScreen, modeUsesSound, type CleaningMode } from '../shared/cleaning-modes'
import { type Settings } from '../shared/shortcut'
import { ShieldProcess, ShieldService } from './shield-service'

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
type FinishKind = SessionResult['kind']

function emergencyWake(): void {
  try {
    if (process.platform === 'darwin') {
      const child = spawn('/usr/bin/caffeinate', ['-u', '-t', '1'], { detached: true, stdio: 'ignore' })
      child.unref()
    } else if (process.platform === 'linux') {
      const child = spawn('xset', ['dpms', 'force', 'on'], { detached: true, stdio: 'ignore' })
      child.unref()
    } else if (process.platform === 'win32') {
      const command = "Add-Type -Namespace NativeMethods -Name Display -MemberDefinition '[DllImport(\"user32.dll\")] public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);'; [NativeMethods.Display]::mouse_event(1,1,0,0,[UIntPtr]::Zero)"
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', command], { detached: true, stdio: 'ignore', windowsHide: true })
      child.unref()
    }
  } catch {}
}

export class CleaningController {
  private snapshot: SessionSnapshot
  private overlayWindows: BrowserWindow[] = []
  private shield: ShieldProcess | null = null
  private autoStopTimer: NodeJS.Timeout | null = null
  private sleepGuard: NodeJS.Timeout | null = null
  private sleepRequestTimer: NodeJS.Timeout | null = null
  private overlayReadyResolvers = new Map<number, () => void>()
  private audioStopWaiters = new Set<() => void>()
  private lastPressed: string[] = []
  private starting = false
  private quitRequested = false
  private finishPromise: Promise<void> | null = null
  private readonly shieldService = new ShieldService()

  constructor(
    private readonly mainWindow: BrowserWindow,
    private settings: Settings,
    private readonly durationMs: number = CLEANING_DURATION_MS,
    private readonly holdMs: number = HOLD_DURATION_MS
  ) {
    this.snapshot = this.idleSnapshot()
  }

  private idleSnapshot(): SessionSnapshot {
    return {
      phase: 'idle',
      mode: null,
      speakerCount: this.settings.speakerCount,
      shortcut: [...this.settings.shortcut],
      durationMs: this.durationMs,
      holdMs: this.holdMs
    }
  }

  getSnapshot(): SessionSnapshot {
    return { ...this.snapshot, shortcut: [...this.snapshot.shortcut] }
  }

  getSettings(): Settings {
    return { speakerCount: this.settings.speakerCount, shortcut: [...this.settings.shortcut] }
  }

  isBusy(): boolean {
    return this.starting || this.snapshot.phase !== 'idle'
  }

  settingsChanged(settings: Settings): void {
    this.settings = { speakerCount: settings.speakerCount, shortcut: [...settings.shortcut] }
    if (this.snapshot.phase === 'idle') {
      this.snapshot = this.idleSnapshot()
      this.emitState()
    }
  }

  private emitState(): void {
    if (!this.mainWindow.isDestroyed()) this.mainWindow.webContents.send(IPC.sessionState, this.getSnapshot())
  }

  private setSnapshot(snapshot: SessionSnapshot): void {
    this.snapshot = snapshot
    this.emitState()
  }

  private loadRenderer(win: BrowserWindow, hash?: string): Promise<void> {
    const devUrl = process.env.VITE_DEV_SERVER_URL
    if (devUrl) return win.loadURL(`${devUrl}${hash ? `#${hash}` : ''}`)
    const file = path.join(__dirname, '../renderer/index.html')
    return hash ? win.loadFile(file, { hash }) : win.loadFile(file)
  }

  private async createOverlayWindow(bounds: Electron.Rectangle, primary: boolean): Promise<BrowserWindow> {
    const win = new BrowserWindow({
      ...bounds,
      show: false,
      frame: false,
      transparent: false,
      backgroundColor: '#000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: true,
      fullscreenable: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      autoHideMenuBar: true,
      hasShadow: false,
      roundedCorners: false,
      webPreferences: {
        preload: path.join(__dirname, '../preload/preload.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        backgroundThrottling: false,
        additionalArguments: [primary ? '--bb-primary=1' : '--bb-primary=0']
      }
    })
    win.setMenu(null)
    win.setAlwaysOnTop(true, 'screen-saver')
    try { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }) } catch {}
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    this.overlayWindows.push(win)
    const ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.overlayReadyResolvers.delete(win.webContents.id)
        reject(new Error('屏幕清洁界面加载超时'))
      }, 5000)
      const done = () => {
        clearTimeout(timer)
        this.overlayReadyResolvers.delete(win.webContents.id)
        resolve()
      }
      this.overlayReadyResolvers.set(win.webContents.id, done)
      win.webContents.once('render-process-gone', () => {
        clearTimeout(timer)
        this.overlayReadyResolvers.delete(win.webContents.id)
        reject(new Error('屏幕清洁界面意外退出'))
      })
    })
    await this.loadRenderer(win, 'overlay')
    await ready
    try { await win.webContents.insertCSS('*, *::before, *::after { cursor: none !important; }') } catch {}
    return win
  }

  private async createOverlays(): Promise<void> {
    const primaryId = screen.getPrimaryDisplay().id
    const displays = screen.getAllDisplays().sort((a, b) => Number(b.id === primaryId) - Number(a.id === primaryId))
    for (const display of displays) {
      await this.createOverlayWindow(display.bounds, display.id === primaryId)
    }
  }

  onOverlayReady(webContentsId: number): void {
    this.overlayReadyResolvers.get(webContentsId)?.()
  }

  onOverlayDismiss(webContentsId: number): void {
    if (this.snapshot.phase !== 'active' || this.snapshot.mode !== 'screen') return
    if (!this.overlayWindows.some((win) => win.webContents.id === webContentsId)) return
    void this.finish('unlocked')
  }

  private broadcastOverlays(channel: string, payload: unknown): void {
    for (const win of this.overlayWindows) {
      if (!win.isDestroyed()) win.webContents.send(channel, payload)
    }
  }

  private destroyOverlays(): void {
    const windows = this.overlayWindows
    this.overlayWindows = []
    this.overlayReadyResolvers.clear()
    for (const win of windows) {
      if (!win.isDestroyed()) win.destroy()
    }
  }

  private clearTimers(): void {
    if (this.autoStopTimer) clearTimeout(this.autoStopTimer)
    if (this.sleepGuard) clearInterval(this.sleepGuard)
    if (this.sleepRequestTimer) clearTimeout(this.sleepRequestTimer)
    this.autoStopTimer = null
    this.sleepGuard = null
    this.sleepRequestTimer = null
  }

  private waitForAudioStop(): Promise<void> {
    return new Promise<void>((resolve) => {
      let finished = false
      const done = () => {
        if (finished) return
        finished = true
        clearTimeout(timer)
        this.audioStopWaiters.delete(done)
        resolve()
      }
      const timer = setTimeout(done, 280)
      this.audioStopWaiters.add(done)
    })
  }

  onAudioStopped(): void {
    for (const done of [...this.audioStopWaiters]) done()
  }

  async startSession(requestedMode: unknown): Promise<ActionResult> {
    const mode = parseCleaningMode(requestedMode)
    if (!mode) return { ok: false, message: '不支持的清洁方式' }
    if (this.starting || this.finishPromise || this.snapshot.phase !== 'idle') {
      return { ok: false, message: '正在进行清洁，请稍候' }
    }
    const usesKeyboard = modeUsesKeyboard(mode)
    const usesScreen = modeUsesScreen(mode)
    const usesSound = modeUsesSound(mode)
    this.starting = true
    this.quitRequested = false
    const currentSettings = this.settings
    const base: SessionSnapshot = {
      phase: 'preparing',
      mode,
      speakerCount: currentSettings.speakerCount,
      shortcut: [...currentSettings.shortcut],
      durationMs: usesSound ? this.durationMs : 0,
      holdMs: this.holdMs
    }
    this.setSnapshot(base)
    let enteredActive = false
    try {
      if (usesKeyboard) {
        const status = await this.shieldService.checkStatus()
        if (!status.available) throw new Error(status.message ?? '当前环境无法锁定键盘')
        if (this.quitRequested) throw new Error('已取消清洁')
      }
      if (usesScreen) await this.createOverlays()
      if (usesKeyboard) {
        const shield = this.shieldService.createProcess(currentSettings.shortcut, this.holdMs, {
          onProgress: (pressed, remainingMs) => this.handleProgress(pressed, remainingMs),
          onUnlocked: () => { void this.finish('unlocked') },
          onDisplay: (ok, message) => this.handleDisplay(ok, message),
          onError: (message) => { void this.finish('error', message) }
        })
        this.shield = shield
        await shield.start()
        if (this.quitRequested) throw new Error('已取消清洁')
      }
      this.lastPressed = []
      if (usesScreen) {
        this.mainWindow.hide()
        if (process.platform === 'darwin') {
          for (const win of this.overlayWindows) {
            try { win.setSimpleFullScreen(true) } catch {}
          }
        }
        for (const win of this.overlayWindows) {
          win.showInactive()
          win.setAlwaysOnTop(true, 'screen-saver')
          win.moveTop()
        }
      }
      const startedAt = Date.now()
      const endsAt = startedAt + (usesSound ? this.durationMs : 0)
      const active: SessionSnapshot = { ...base, phase: 'active', startedAt, endsAt }
      this.setSnapshot(active)
      if (usesScreen) {
        const overlayBase: Omit<OverlayPayload, 'primary'> = {
          mode: mode === 'keyboard-screen' ? 'keyboard-screen' : 'screen',
          speakerCount: base.speakerCount,
          shortcut: [...base.shortcut],
          holdMs: this.holdMs,
          durationMs: base.durationMs,
          startedAt,
          endsAt,
          platform: process.platform === 'darwin' || process.platform === 'win32' ? process.platform : 'linux'
        }
        this.overlayWindows.forEach((win, index) => {
          if (!win.isDestroyed()) win.webContents.send(IPC.overlayState, { ...overlayBase, primary: index === 0 })
        })
      }
      enteredActive = true
      if (usesSound) {
        this.autoStopTimer = setTimeout(() => { void this.finish('complete') }, this.durationMs)
      }
      if (mode === 'keyboard-screen') {
        this.sleepGuard = setInterval(() => {
          if (this.snapshot.phase === 'active' && this.shield && this.lastPressed.length === 0) this.shield.send('sleep')
        }, 1000)
        this.sleepRequestTimer = setTimeout(() => {
          this.sleepRequestTimer = null
          if (this.snapshot.phase === 'active' && this.shield && this.lastPressed.length === 0) this.shield.send('sleep')
        }, 80)
      }
      this.starting = false
      return { ok: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : '无法开始清洁'
      this.starting = false
      this.clearTimers()
      const shield = this.shield
      this.shield = null
      if (shield) {
        if (mode === 'keyboard-screen') shield.send('wake')
        if (mode === 'keyboard-screen') await delay(220)
        await shield.stop()
      }
      this.destroyOverlays()
      if (mode === 'keyboard-screen') emergencyWake()
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.show()
        this.mainWindow.focus()
      }
      this.setSnapshot(this.idleSnapshot())
      if (enteredActive) this.mainWindow.webContents.send(IPC.sessionResult, { kind: 'error', message } satisfies SessionResult)
      return { ok: false, message }
    }
  }

  async stopSession(): Promise<ActionResult> {
    if (this.snapshot.phase !== 'active' || this.snapshot.mode !== 'sound') {
      return { ok: false, message: '当前模式需按界面提示退出' }
    }
    await this.finish('cancelled')
    return { ok: true }
  }

  private handleProgress(pressed: string[], remainingMs: number): void {
    if (this.snapshot.phase !== 'active') return
    const mode = this.snapshot.mode
    if (mode === 'keyboard-screen') {
      const hadPressed = this.lastPressed.length > 0
      const hasPressed = pressed.length > 0
      if (!hadPressed && hasPressed && this.shield) this.shield.send('wake')
      if (hadPressed && !hasPressed && this.shield) this.shield.send('sleep')
    }
    this.lastPressed = [...pressed]
    const progress: OverlayProgress = { pressed: [...pressed], remainingMs, holdMs: this.holdMs }
    if (modeUsesScreen(mode as CleaningMode)) this.broadcastOverlays(IPC.overlayProgress, progress)
    if (!this.mainWindow.isDestroyed()) this.mainWindow.webContents.send(IPC.sessionProgress, progress)
  }

  private handleDisplay(ok: boolean, message?: string): void {
    if (ok || this.snapshot.phase !== 'active' || this.snapshot.mode !== 'keyboard-screen') return
    if (!this.lastPressed.length) void this.finish('error', message ?? '无法控制显示器')
  }

  private finish(kind: FinishKind, errorMessage?: string): Promise<void> {
    if (this.finishPromise) return this.finishPromise
    this.finishPromise = this.performFinish(kind, errorMessage).finally(() => { this.finishPromise = null })
    return this.finishPromise
  }

  private async performFinish(kind: FinishKind, errorMessage?: string): Promise<void> {
    if (this.snapshot.phase === 'idle') return
    const mode = this.snapshot.mode
    this.clearTimers()
    const wasActive = this.snapshot.phase === 'active'
    const audioWait = wasActive && mode === 'sound' ? this.waitForAudioStop() : Promise.resolve()
    this.setSnapshot({ ...this.snapshot, phase: 'finishing' })
    await audioWait
    const shield = this.shield
    this.shield = null
    if (shield) {
      if (mode === 'keyboard-screen') shield.send('wake')
      if (mode === 'keyboard-screen') await delay(260)
      await shield.stop()
    } else if (mode === 'keyboard-screen') {
      emergencyWake()
    }
    this.destroyOverlays()
    this.lastPressed = []
    if (!this.quitRequested && !this.mainWindow.isDestroyed()) {
      this.mainWindow.show()
      this.mainWindow.focus()
    }
    let message = errorMessage ?? '清洁意外中止，已恢复所有状态。'
    if (kind !== 'error') {
      if (kind === 'cancelled') message = mode === 'sound' ? '已停止声音清洁。' : '已取消清洁，所有状态已恢复。'
      else if (mode === 'sound') message = kind === 'complete' ? '声音清洁已完成，已自动停止。' : '已退出声音清洁。'
      else if (mode === 'keyboard') message = '已退出键盘清洁，键盘已恢复。'
      else if (mode === 'screen') message = '已退出屏幕清洁，已恢复主界面。'
      else if (mode === 'keyboard-screen') message = kind === 'unlocked' ? '已退出清洁，键盘和屏幕已恢复。' : '清洁已结束，键盘和屏幕已恢复。'
      else message = '清洁已结束，所有状态已恢复。'
    }
    this.setSnapshot(this.idleSnapshot())
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC.sessionResult, { kind, message } satisfies SessionResult)
    }
  }

  async forceStopForQuit(): Promise<void> {
    this.quitRequested = true
    for (let attempt = 0; attempt < 120 && this.starting; attempt += 1) await delay(50)
    if (this.snapshot.phase !== 'idle') await this.finish('cancelled')
  }
}
