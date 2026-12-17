import { app, shell } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { parseShieldEvent, type ActionResult, type AudioStatus, type AudioTestResult, type ShieldEvent, type ShieldStatus } from '../shared/protocol'

export interface ShieldCallbacks {
  onProgress(pressed: string[], remainingMs: number): void
  onUnlocked(): void
  onDisplay(ok: boolean, message?: string): void
  onError(message: string): void
}

interface HelperSpec {
  command: string
  prefixArgs: string[]
  exists: boolean
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function helperSpec(): HelperSpec {
  const override = process.env.BYTEBREEZE_SHIELD_PATH
  if (override) {
    const resolved = path.resolve(override)
    const isScript = /\.(mjs|cjs|js)$/.test(resolved)
    if (isScript) {
      return { command: process.env.BYTEBREEZE_NODE_PATH || 'node', prefixArgs: [resolved], exists: existsSync(resolved) }
    }
    return { command: resolved, prefixArgs: [], exists: existsSync(resolved) }
  }
  const base = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '../../resources')
  if (process.platform === 'darwin') {
    const executable = path.join(base, 'shield', 'darwin', 'ByteBreezeShield.app', 'Contents', 'MacOS', 'ByteBreezeShield')
    return { command: executable, prefixArgs: [], exists: existsSync(executable) }
  }
  if (process.platform === 'win32') {
    const executable = path.join(base, 'shield', 'win32', 'ByteBreezeShield.exe')
    return { command: executable, prefixArgs: [], exists: existsSync(executable) }
  }
  const executable = path.join(base, 'shield', 'linux', 'ByteBreezeShield')
  return { command: executable, prefixArgs: [], exists: existsSync(executable) }
}

function parseLines(chunk: string, pending: string): { events: ShieldEvent[]; pending: string } {
  const combined = pending + chunk
  const parts = combined.split(/\r?\n/)
  const pendingText = parts.pop() ?? ''
  const events: ShieldEvent[] = []
  for (const part of parts) {
    const line = part.trim()
    if (!line) continue
    const event = parseShieldEvent(line)
    if (event) events.push(event)
  }
  return { events, pending: pendingText }
}

export class ShieldService {
  private missingMessage(): string {
    return '未找到键盘保护组件，请重新安装应用'
  }

  async checkStatus(): Promise<ShieldStatus> {
    const spec = helperSpec()
    if (!spec.exists) return { available: false, needsPermission: false, message: this.missingMessage() }
    return new Promise<ShieldStatus>((resolve) => {
      let settled = false
      let pending = ''
      let stderr = ''
      const child = spawn(spec.command, [...spec.prefixArgs, '--check'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      const finish = (status: ShieldStatus) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(status)
      }
      const timer = setTimeout(() => {
        finish({ available: false, needsPermission: false, message: '检查键盘保护组件超时' })
        try { child.kill('SIGKILL') } catch {}
      }, 8000)
      child.stdout.setEncoding('utf8')
      child.stderr.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => {
        const parsed = parseLines(chunk, pending)
        pending = parsed.pending
        for (const event of parsed.events) {
          if (event.type === 'permission') {
            if (event.granted) finish({ available: true, needsPermission: false })
            else finish({ available: false, needsPermission: process.platform === 'darwin', message: event.message ?? '当前环境无法锁定键盘' })
          } else if (event.type === 'error') {
            finish({ available: false, needsPermission: false, message: event.message })
          }
        }
      })
      child.stderr.on('data', (chunk: string) => { stderr += chunk })
      child.on('error', () => finish({ available: false, needsPermission: false, message: this.missingMessage() }))
      child.on('exit', () => {
        if (!settled) finish({ available: false, needsPermission: false, message: stderr.trim() || '键盘保护组件未通过检查' })
      })
    })
  }

  async requestPermission(): Promise<ActionResult> {
    const spec = helperSpec()
    if (!spec.exists) return { ok: false, message: this.missingMessage() }
    await new Promise<void>((resolve) => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve()
      }
      const child = spawn(spec.command, [...spec.prefixArgs, '--request'], { stdio: 'ignore', windowsHide: true })
      const timer = setTimeout(() => { finish(); try { child.kill('SIGKILL') } catch {} }, 2500)
      child.on('error', finish)
      child.on('exit', finish)
    })
    if (process.platform === 'darwin') {
      try {
        await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility')
      } catch {
        return { ok: false, message: '无法打开系统设置，请手动前往「隐私与安全性 → 辅助功能」' }
      }
    }
    return { ok: true }
  }

  private queryMode(mode: '--audio-check' | '--audio-unmute', accepted: ShieldEvent['type'][], timeoutMs = 8000): Promise<ShieldEvent | null> {
    const spec = helperSpec()
    if (!spec.exists) return Promise.resolve(null)
    return new Promise<ShieldEvent | null>((resolve) => {
      let settled = false
      let pending = ''
      const child = spawn(spec.command, [...spec.prefixArgs, mode], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      const finish = (event: ShieldEvent | null) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        try { if (child.exitCode === null && child.signalCode === null) child.kill() } catch {}
        resolve(event)
      }
      const timer = setTimeout(() => finish(null), timeoutMs)
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => {
        const parsed = parseLines(chunk, pending)
        pending = parsed.pending
        for (const event of parsed.events) {
          if (accepted.includes(event.type)) finish(event)
        }
      })
      child.on('error', () => finish(null))
      child.on('exit', () => finish(null))
    })
  }

  async checkAudio(): Promise<AudioStatus> {
    const event = await this.queryMode('--audio-check', ['audio', 'error'])
    if (event?.type === 'audio') {
      return {
        available: event.available,
        muted: event.muted,
        supported: event.supported,
        deviceName: event.deviceName,
        message: event.message
      }
    }
    return { available: true, muted: false, supported: false }
  }

  async enableAudio(): Promise<AudioTestResult> {
    const event = await this.queryMode('--audio-unmute', ['audio-test', 'error'])
    if (event?.type === 'audio-test') {
      return {
        ok: event.ok,
        available: event.available,
        muted: event.muted,
        silent: event.silent,
        deviceName: event.deviceName,
        message: event.message
      }
    }
    return {
      ok: false,
      available: true,
      muted: false,
      silent: true,
      message: event?.type === 'error' ? event.message : '无法开启扬声器，请重试。'
    }
  }

  createProcess(tokens: string[], holdMs: number, callbacks: ShieldCallbacks): ShieldProcess {
    const spec = helperSpec()
    return new ShieldProcess(spec, tokens, holdMs, callbacks, this.missingMessage())
  }
}

export class ShieldProcess {
  private child: ChildProcessWithoutNullStreams | null = null
  private buffer = ''
  private stderr = ''
  private stopping = false
  private unlocked = false
  private readyResolve: (() => void) | null = null
  private readyReject: ((error: Error) => void) | null = null
  private startTimer: NodeJS.Timeout | null = null

  constructor(
    private readonly spec: HelperSpec,
    private readonly tokens: string[],
    private readonly holdMs: number,
    private readonly callbacks: ShieldCallbacks,
    private readonly missingMessage: string
  ) {}

  get isUnlocked(): boolean {
    return this.unlocked
  }

  start(): Promise<void> {
    if (!this.spec.exists) return Promise.reject(new Error(this.missingMessage))
    const args = [...this.spec.prefixArgs, '--keys', this.tokens.join(','), '--hold-ms', String(this.holdMs)]
    const child = spawn(this.spec.command, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.child = child
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    return new Promise<void>((resolve, reject) => {
      const fail = (error: Error) => {
        if (!this.readyReject) return
        this.readyReject = null
        this.readyResolve = null
        if (this.startTimer) clearTimeout(this.startTimer)
        reject(error)
      }
      this.readyReject = fail
      this.readyResolve = () => {
        this.readyReject = null
        this.readyResolve = null
        if (this.startTimer) clearTimeout(this.startTimer)
        resolve()
      }
      this.startTimer = setTimeout(() => fail(new Error('键盘保护组件启动超时')), 8000)
      child.stdout.on('data', (chunk: string) => {
        const parsed = parseLines(chunk, this.buffer)
        this.buffer = parsed.pending
        for (const event of parsed.events) this.handleEvent(event)
      })
      child.stderr.on('data', (chunk: string) => { this.stderr = (this.stderr + chunk).slice(-2000) })
      child.on('error', (error: NodeJS.ErrnoException) => {
        const message = error.code === 'ENOENT' ? this.missingMessage : `键盘保护组件无法启动：${error.message}`
        if (this.readyReject) fail(new Error(message))
        else if (!this.stopping && !this.unlocked) this.callbacks.onError(message)
      })
      child.on('exit', () => {
        if (this.stopping) return
        const message = this.stderr.trim() || '键盘保护组件意外退出'
        if (this.readyReject) fail(new Error(message))
        else if (!this.unlocked) this.callbacks.onError(message)
      })
    })
  }

  private handleEvent(event: ShieldEvent): void {
    if (event.type === 'ready') {
      this.readyResolve?.()
      return
    }
    if (event.type === 'permission') {
      if (!event.granted) {
        const error = new Error(event.message ?? '需要开启辅助功能权限')
        if (this.readyReject) this.readyReject(error)
        else if (!this.stopping) this.callbacks.onError(error.message)
      }
      return
    }
    if (event.type === 'progress') {
      if (!this.stopping) this.callbacks.onProgress(event.pressed, event.remainingMs)
      return
    }
    if (event.type === 'unlocked') {
      if (this.unlocked) return
      this.unlocked = true
      this.callbacks.onUnlocked()
      return
    }
    if (event.type === 'display') {
      if (!this.stopping) this.callbacks.onDisplay(event.ok, event.message)
      return
    }
    if (event.type === 'error') {
      if (this.readyReject) this.readyReject(new Error(event.message))
      else if (!this.stopping) this.callbacks.onError(event.message)
    }
  }

  send(command: 'sleep' | 'wake' | 'quit'): void {
    const child = this.child
    if (!child || child.stdin.destroyed || !child.stdin.writable) return
    try { child.stdin.write(`${command}\n`) } catch {}
  }

  async stop(): Promise<void> {
    const child = this.child
    if (!child) return
    this.stopping = true
    this.child = null
    if (this.readyReject) this.readyReject(new Error('会话已结束'))
    const isGone = () => child.exitCode !== null || child.signalCode !== null
    if (isGone()) return
    const exitPromise = new Promise<void>((resolve) => { child.once('exit', () => resolve()) })
    try {
      if (!child.stdin.destroyed) {
        child.stdin.write('quit\n')
        child.stdin.end()
      }
    } catch {}
    await Promise.race([exitPromise, delay(550)])
    if (!isGone()) {
      try { child.kill('SIGKILL') } catch {}
      await Promise.race([exitPromise, delay(350)])
    }
  }
}
