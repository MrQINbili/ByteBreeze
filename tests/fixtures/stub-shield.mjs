import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const valueOf = (flag, fallback = '') => {
  const index = args.indexOf(flag)
  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback
}
const denied = process.env.STUB_DENIED === '1'
const logPath = process.env.STUB_LOG || ''
const controlPath = process.env.STUB_CONTROL || ''
const audioStatePath = process.env.STUB_AUDIO_STATE || ''
const emit = (event) => {
  process.stdout.write(JSON.stringify(event) + '\n')
}
const log = (type, extra = {}) => {
  if (!logPath) return
  try { appendFileSync(logPath, JSON.stringify({ t: Date.now(), pid: process.pid, type, ...extra }) + '\n') } catch {}
}
const readAudioState = () => {
  const fallback = { available: true, muted: false, supported: true, deviceName: 'Mock Speakers' }
  if (!audioStatePath || !existsSync(audioStatePath)) return fallback
  try { return { ...fallback, ...JSON.parse(readFileSync(audioStatePath, 'utf8')) } } catch { return fallback }
}
const writeAudioState = (state) => {
  if (audioStatePath) writeFileSync(audioStatePath, JSON.stringify(state))
}

if (args.includes('--audio-check')) {
  const state = readAudioState()
  log('audio-check', { muted: state.muted, available: state.available })
  emit({ type: 'audio', ...state })
  process.exit(0)
}

if (args.includes('--audio-unmute')) {
  const state = readAudioState()
  if (!state.available) {
    log('audio-unmute', { ok: false, silent: true })
    emit({ type: 'audio-test', ok: false, available: false, muted: false, silent: true, message: '未检测到可用的默认扬声器' })
    process.exit(0)
  }
  writeAudioState({ ...state, muted: false })
  log('audio-unmute', { ok: true, silent: true })
  emit({ type: 'audio-test', ok: true, available: true, muted: false, silent: true, deviceName: state.deviceName })
  process.exit(0)
}

if (args.includes('--check') || args.includes('--request')) {
  if (denied) emit({ type: 'permission', granted: false, message: '需要开启辅助功能权限' })
  else emit({ type: 'permission', granted: true })
  process.exit(0)
}

if (denied) {
  emit({ type: 'permission', granted: false, message: '需要开启辅助功能权限' })
  process.exit(3)
}

const targets = valueOf('--keys', 'ShiftLeft,ShiftRight').split(',').filter(Boolean).slice(0, 3)
const holdMs = Number(valueOf('--hold-ms', '2000')) || 2000
let pressed = new Set()
let holdingSince = null
let unlocked = false
let failDisplayOnce = false
let lastControlSeq = null

log('spawn', { keys: targets, holdMs })
emit({ type: 'progress', pressed: [], remainingMs: holdMs, holdMs })
emit({ type: 'ready' })

const emitProgress = (remainingMs) => {
  const ordered = targets.filter((key) => pressed.has(key))
  emit({ type: 'progress', pressed: ordered, remainingMs, holdMs })
}

const hold = (keys) => {
  if (unlocked) return
  const wanted = Array.isArray(keys) ? keys : targets
  pressed = new Set(wanted.filter((key) => targets.includes(key)))
  holdingSince = pressed.size === targets.length ? Date.now() : null
  log('press', { keys: [...pressed], holding: holdingSince !== null })
  emitProgress(holdMs)
}

const release = () => {
  if (unlocked) return
  pressed = new Set()
  holdingSince = null
  log('release')
  emitProgress(holdMs)
}

const timer = setInterval(() => {
  if (unlocked || holdingSince === null) return
  const remaining = holdMs - (Date.now() - holdingSince)
  if (remaining <= 0.5) {
    unlocked = true
    holdingSince = null
    log('unlocked')
    emit({ type: 'unlocked' })
    return
  }
  emitProgress(remaining)
}, 33)

const readControl = () => {
  if (!controlPath || !existsSync(controlPath)) return
  let control
  try { control = JSON.parse(readFileSync(controlPath, 'utf8')) } catch { return }
  if (!control || control.seq === lastControlSeq) return
  lastControlSeq = control.seq
  if (control.action === 'press' || control.action === 'pressAll') hold(control.keys ?? targets)
  else if (control.action === 'partial') hold([targets[0]])
  else if (control.action === 'release') release()
  else if (control.action === 'failDisplay') { failDisplayOnce = true; log('failDisplayArmed') }
  else if (control.action === 'crash') { log('crashRequested'); process.exit(1) }
  else if (control.action === 'error') { log('errorRequested'); emit({ type: 'error', message: '模拟键盘保护异常' }) }
  else if (control.action === 'quit') process.exit(0)
}
const controlTimer = setInterval(readControl, 25)

const handleCommand = (line) => {
  const command = line.trim()
  if (!command) return
  if (command === 'quit') { log('quit'); clearInterval(timer); clearInterval(controlTimer); process.exit(0) }
  if (command === 'sleep') {
    log('sleep')
    if (failDisplayOnce) {
      failDisplayOnce = false
      emit({ type: 'display', ok: false, message: '模拟：无法关闭显示器' })
    }
  }
  if (command === 'wake') { log('wake') }
}

let buffer = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  buffer += chunk
  const lines = buffer.split(/\r?\n/)
  buffer = lines.pop() ?? ''
  for (const line of lines) handleCommand(line)
})
process.stdin.on('end', () => { log('stdin-end'); process.exit(0) })
process.stdin.on('close', () => { log('stdin-close'); process.exit(0) })
process.stdin.on('error', () => process.exit(0))
process.on('SIGTERM', () => { log('sigterm'); process.exit(0) })
process.on('SIGINT', () => { log('sigint'); process.exit(0) })
