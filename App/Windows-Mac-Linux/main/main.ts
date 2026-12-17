import { app, BrowserWindow, ipcMain, Menu, session } from 'electron'
import path from 'node:path'
import { CLEANING_DURATION_MS, HOLD_DURATION_MS } from '../shared/constants'
import { IPC, type ActionResult, type AudioStatus, type AudioTestResult, type BootstrapState, type SettingsUpdateResult } from '../shared/protocol'
import { normalizePlatform } from '../shared/shortcut'
import { CleaningController } from './session-controller'
import { SettingsStore } from './settings-store'
import { ShieldService } from './shield-service'

if (process.env.BYTEBREEZE_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.BYTEBREEZE_USER_DATA_DIR))
}

const hasLock = app.requestSingleInstanceLock()
let mainWindow: BrowserWindow | null = null
let controller: CleaningController | null = null
let store: SettingsStore | null = null
let quitting = false
let quitPrepared = false
const shieldService = new ShieldService()

function loadRenderer(win: BrowserWindow): Promise<void> {
  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) return win.loadURL(devUrl)
  return win.loadFile(path.join(__dirname, '../renderer/index.html'))
}

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin'
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 680,
    useContentSize: true,
    show: false,
    backgroundColor: '#F4F1E8',
    title: 'ByteBreeze',
    autoHideMenuBar: true,
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 18, y: 18 } }
      : { frame: false }),
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  })
  win.setMenu(null)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-attach-webview', (event) => event.preventDefault())
  return win
}

function isMainSender(sender: Electron.WebContents): boolean {
  return Boolean(mainWindow && !mainWindow.isDestroyed() && sender.id === mainWindow.webContents.id)
}

function registerIpc(win: BrowserWindow, settingsStore: SettingsStore, cleaning: CleaningController): void {
  ipcMain.handle(IPC.bootstrap, async (event): Promise<BootstrapState> => {
    if (!isMainSender(event.sender)) throw new Error('Unauthorized sender')
    return {
      settings: settingsStore.get(),
      session: cleaning.getSnapshot(),
      platform: normalizePlatform(process.platform),
      shield: await shieldService.checkStatus(),
      durationMs: CLEANING_DURATION_MS,
      holdMs: HOLD_DURATION_MS,
      version: app.getVersion(),
      audioMuted: process.env.BYTEBREEZE_TEST_AUDIO_SILENT === '1',
      audio: await shieldService.checkAudio()
    }
  })
  ipcMain.handle(IPC.updateSettings, async (event, patch: unknown): Promise<SettingsUpdateResult> => {
    if (!isMainSender(event.sender)) return { ok: false, message: '无效的设置请求' }
    if (cleaning.isBusy()) return { ok: false, message: '清洁进行中，暂时无法修改设置' }
    const result = settingsStore.update(patch)
    if (!result.ok) return { ok: false, message: result.message }
    cleaning.settingsChanged(result.value)
    return { ok: true, settings: result.value }
  })
  ipcMain.handle(IPC.startSession, async (event, mode: unknown): Promise<ActionResult> => {
    if (!isMainSender(event.sender)) return { ok: false, message: '无效的启动请求' }
    return cleaning.startSession(mode)
  })
  ipcMain.handle(IPC.sessionStop, async (event): Promise<ActionResult> => {
    if (!isMainSender(event.sender)) return { ok: false, message: '无效的停止请求' }
    return cleaning.stopSession()
  })
  ipcMain.handle(IPC.shieldStatus, async (event) => {
    if (!isMainSender(event.sender)) return { available: false, needsPermission: false, message: '无效请求' }
    return shieldService.checkStatus()
  })
  ipcMain.handle(IPC.shieldRequest, async (event): Promise<ActionResult> => {
    if (!isMainSender(event.sender)) return { ok: false, message: '无效请求' }
    return shieldService.requestPermission()
  })
  ipcMain.handle(IPC.audioCheck, async (event): Promise<AudioStatus> => {
    if (!isMainSender(event.sender)) return { available: false, muted: false, supported: false, message: '无效请求' }
    return shieldService.checkAudio()
  })
  ipcMain.handle(IPC.audioEnable, async (event): Promise<AudioTestResult> => {
    if (!isMainSender(event.sender)) return { ok: false, available: false, muted: false, silent: true, message: '无效请求' }
    return shieldService.enableAudio()
  })
  ipcMain.on(IPC.audioStopped, (event) => {
    if (isMainSender(event.sender)) cleaning.onAudioStopped()
  })
  ipcMain.on(IPC.overlayReady, (event) => {
    cleaning.onOverlayReady(event.sender.id)
  })
  ipcMain.on(IPC.overlayDismiss, (event) => {
    cleaning.onOverlayDismiss(event.sender.id)
  })
  ipcMain.on(IPC.windowMinimize, (event) => {
    if (isMainSender(event.sender) && !cleaning.isBusy()) win.minimize()
  })
  ipcMain.on(IPC.windowClose, (event) => {
    if (isMainSender(event.sender) && !win.isDestroyed()) win.close()
  })
  void ipcMain
}

function beginQuit(): void {
  if (quitting) return
  quitting = true
  const current = controller
  if (!current) {
    quitPrepared = true
    app.quit()
    return
  }
  void current.forceStopForQuit().finally(() => {
    quitPrepared = true
    app.quit()
  })
}

app.on('second-instance', () => {
  if (!controller?.isBusy() && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show()
    mainWindow.focus()
  }
})

app.on('before-quit', (event) => {
  if (quitPrepared || !controller?.isBusy()) return
  event.preventDefault()
  beginQuit()
})

app.on('window-all-closed', () => {
  app.quit()
})

if (!hasLock) {
  app.quit()
} else {
  void app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
    mainWindow = createMainWindow()
    if (process.env.BYTEBREEZE_TEST_AUDIO_SILENT === '1') mainWindow.webContents.setAudioMuted(true)
    store = new SettingsStore(path.join(app.getPath('userData'), 'settings.json'))
    controller = new CleaningController(mainWindow, store.get())
    registerIpc(mainWindow, store, controller)
    mainWindow.on('close', (event) => {
      if (!quitPrepared && controller?.isBusy()) {
        event.preventDefault()
        app.quit()
      }
    })
    mainWindow.on('closed', () => {
      mainWindow = null
      app.quit()
    })
    mainWindow.once('ready-to-show', () => mainWindow?.show())
    try {
      await loadRenderer(mainWindow)
    } catch (error) {
      console.error(error)
      app.exit(1)
    }
  })
}
