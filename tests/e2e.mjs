import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const projectDir = path.join(root, 'App', 'Windows-Mac-Linux')
const { _electron: electron } = createRequire(path.join(projectDir, 'package.json'))('playwright-core')
const tmp = path.join(root, '.tmp', 'e2e')
const results = path.join(root, 'test-results')
const userData = path.join(tmp, 'userdata')
const controlPath = path.join(tmp, 'control.json')
const logPath = path.join(tmp, 'shield.log')
const audioStatePath = path.join(tmp, 'audio-state.json')
const stub = path.join(root, 'tests', 'fixtures', 'stub-shield.mjs')
rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp, { recursive: true })
rmSync(results, { recursive: true, force: true })
mkdirSync(results, { recursive: true })

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let controlSeq = 0
const resetControl = () => {
  controlSeq = 0
  writeFileSync(controlPath, JSON.stringify({ seq: 0, action: 'none' }))
}
const sendControl = (payload) => {
  controlSeq += 1
  writeFileSync(controlPath, JSON.stringify({ seq: controlSeq, ...payload }))
}
const readEvents = () => {
  if (!existsSync(logPath)) return []
  return readFileSync(logPath, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
    try { return JSON.parse(line) } catch { return null }
  }).filter(Boolean)
}
const readSettings = () => JSON.parse(readFileSync(path.join(userData, 'settings.json'), 'utf8'))
const waitFor = async (condition, label, timeout = 10000, interval = 40) => {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const value = await condition()
    if (value) return value
    await delay(interval)
  }
  throw new Error(`Timed out waiting for ${label}`)
}
const waitLog = async (predicate, label, timeout = 6000) => {
  let matched = []
  await waitFor(() => {
    const events = readEvents()
    if (!predicate(events)) return false
    matched = events
    return true
  }, `shield log: ${label}`, timeout)
  return matched
}

resetControl()
writeFileSync(audioStatePath, JSON.stringify({ available: true, muted: true, supported: true, deviceName: 'Mock Speakers' }))
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  args: ['--no-sandbox', '--disable-gpu', '--mute-audio', projectDir],
  cwd: projectDir,
  env: {
    ...env,
    BYTEBREEZE_USER_DATA_DIR: userData,
    BYTEBREEZE_SHIELD_PATH: stub,
    STUB_LOG: logPath,
    STUB_CONTROL: controlPath,
    STUB_AUDIO_STATE: audioStatePath,
    BYTEBREEZE_TEST_AUDIO_SILENT: '1',
    BYTEBREEZE_NODE_PATH: process.execPath
  }
})
app.process().stderr?.on('data', (chunk) => {
  const text = String(chunk)
  if (text.includes('FATAL') || text.includes('Unhandled')) process.stderr.write('[electron] ' + text)
})

const screenshot = async (page, name) => page.screenshot({ path: path.join(results, name) })
const dismissToast = async () => {
  const close = page.locator('.toast__close')
  if (await close.count()) {
    await close.click()
    await page.waitForSelector('.toast', { state: 'detached' })
  }
}
const page = await app.firstWindow()
await page.waitForSelector('.app-shell', { timeout: 15000 })
await page.waitForFunction(() => document.querySelector('.hero__title')?.textContent === '让声音，重新清透。')
assert.equal(await page.title(), 'ByteBreeze')
const viewport = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }))
console.log('viewport', JSON.stringify(viewport))
assert.equal(viewport.w, 1180)
assert.equal(viewport.h, 760)
await page.waitForSelector('dialog.audio-dialog[open]', { timeout: 8000 })
await delay(240)
assert.equal(await page.locator('#audio-dialog-title').innerText(), '扬声器正处于静音状态')
assert.match(await page.locator('.audio-card__text').innerText(), /不会播放任何音频/)
assert.equal(await page.locator('.audio-device strong').innerText(), 'Mock Speakers')
assert.equal(await page.locator('.start-button').isDisabled(), true)
await screenshot(page, '01-audio-muted.png')
await page.locator('.audio-dialog .secondary-button').click()
await page.waitForFunction(() => !document.querySelector('dialog.audio-dialog')?.hasAttribute('open'))
assert.match(await page.locator('.shield-banner').last().innerText(), /扬声器处于静音状态/)
assert.equal(await page.locator('.start-button').isDisabled(), true)
await page.locator('.shield-banner .banner-action').last().click()
await page.waitForSelector('dialog.audio-dialog[open]')
await page.locator('.audio-dialog .primary-dialog-button').click()
await page.waitForFunction(() => !document.querySelector('dialog.audio-dialog')?.hasAttribute('open'))
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /扬声器已开启，静默检测通过/)
assert.equal(JSON.parse(readFileSync(audioStatePath, 'utf8')).muted, false)
const audioEvents = readEvents().filter((entry) => entry.type === 'audio-check' || entry.type === 'audio-unmute')
assert.ok(audioEvents.some((entry) => entry.type === 'audio-check' && entry.muted === true))
assert.ok(audioEvents.some((entry) => entry.type === 'audio-unmute' && entry.ok === true && entry.silent === true))
assert.equal(await page.locator('.app-shell').getAttribute('data-audio-state'), 'idle')
assert.equal(await page.locator('.start-button').isDisabled(), false)
await dismissToast()
await screenshot(page, '01-home.png')
console.log('PASS muted-speaker prompt, confirmed enable, silent check and home screenshot')

const option = (label) => page.locator('.speaker-option').filter({ hasText: label })
await option('三扬声器').click()
await page.waitForFunction(() => document.querySelector('.speaker-option[aria-pressed="true"]')?.textContent?.includes('三扬声器'))
assert.equal(await option('三扬声器').getAttribute('aria-pressed'), 'true')
assert.equal(await page.locator('.start-button').isDisabled(), true)
assert.match(await page.locator('.warning-box').innerText(), /音量明显叠加/)
await screenshot(page, '02-three-speakers.png')
await page.locator('.confirm-check').click()
await waitFor(async () => !(await page.locator('.start-button').isDisabled()), 'start enabled after confirmation')
await option('单扬声器').click()
await page.waitForFunction(() => document.querySelector('.speaker-option[aria-pressed="true"]')?.textContent?.includes('单扬声器'))
assert.equal(await page.locator('.warning-box').count(), 0)
assert.equal(await page.locator('.confirm-check').count(), 0)
assert.equal(await page.locator('.start-button').isDisabled(), false)
await option('双扬声器').click()
await page.waitForFunction(() => document.querySelector('.speaker-option[aria-pressed="true"]')?.textContent?.includes('双扬声器'))
assert.equal(readSettings().speakerCount, 2)
console.log('PASS speaker selection, triple-speaker guard and persistence')

const openSettings = async () => {
  await page.locator('.nav-item').filter({ hasText: '退出快捷键' }).click()
  await page.waitForSelector('dialog.settings-dialog[open]')
}
const closeSettings = async () => {
  await page.locator('.settings-dialog .icon-button').click()
  await page.waitForFunction(() => !document.querySelector('dialog.settings-dialog')?.hasAttribute('open'))
}
await openSettings()
await delay(260)
await screenshot(page, '03-settings.png')
const recordButton = page.locator('.record-button')
await recordButton.click()
await recordButton.focus()
await page.keyboard.down('Control')
await page.keyboard.down('k')
await delay(90)
await page.keyboard.up('k')
await page.keyboard.up('Control')
await waitFor(async () => (await page.locator('.shortcut-current .keycap').allInnerTexts()).join(',') === '左 Ctrl,K', 'custom shortcut displayed')
await page.waitForSelector('.settings-saved')
await delay(200)
assert.deepEqual(readSettings().shortcut, ['ControlLeft', 'KeyK'])
await screenshot(page, '04-settings-custom.png')
await closeSettings()
console.log('PASS custom shortcut recording and persistence')

const getOverlay = async () => {
  const overlay = await waitFor(() => app.windows().find((candidate) => !candidate.isClosed() && candidate.url().includes('#overlay')), 'overlay window', 8000)
  await overlay.waitForSelector('.overlay-root--active', { timeout: 8000 })
  return overlay
}
const windowSnapshot = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((win) => ({
  url: win.webContents.getURL(),
  visible: win.isVisible(),
  destroyed: win.isDestroyed()
})))
const waitPhase = (phase, timeout = 10000) => page.waitForFunction((expected) => document.querySelector('.app-shell')?.getAttribute('data-session-phase') === expected, phase, { timeout })
const waitAudio = (state, timeout = 4000) => page.waitForFunction((expected) => document.querySelector('.app-shell')?.getAttribute('data-audio-state') === expected, state, { timeout })
const startSession = async () => {
  await page.locator('.start-button').click()
  await waitPhase('active', 12000)
}
const expectRestored = async (expectedWindows = 1) => {
  await waitPhase('idle', 5000)
  await waitFor(async () => (await windowSnapshot()).length === expectedWindows, 'overlay windows closed')
  const windows = await windowSnapshot()
  const main = windows.find((entry) => !entry.url.includes('#overlay'))
  assert.equal(main.visible, true)
  await waitAudio('stopped')
}

resetControl()
const spawnBeforeCustom = readEvents().filter((entry) => entry.type === 'spawn').length
await startSession()
const customOverlay = await getOverlay()
const customSpawn = await waitLog((events) => events.filter((entry) => entry.type === 'spawn').length === spawnBeforeCustom + 1 && events.some((entry) => entry.type === 'sleep'), 'custom session spawned and display off')
const customSpawnEvent = customSpawn.filter((entry) => entry.type === 'spawn').at(-1)
assert.deepEqual(customSpawnEvent.keys, ['ControlLeft', 'KeyK'])
assert.equal(customSpawnEvent.holdMs, 2000)
await waitAudio('playing')
const hiddenDuringActive = (await windowSnapshot()).find((entry) => !entry.url.includes('#overlay'))
assert.equal(hiddenDuringActive.visible, false)
assert.equal(await customOverlay.locator('.overlay-root').getAttribute('data-visible'), 'false')
assert.equal(await customOverlay.locator('.hold-readout__number').innerText(), '2.0')
const customHint = await customOverlay.locator('.overlay-hint').innerText()
assert.match(customHint, /左 Ctrl/)
assert.match(customHint, /K/)
assert.match(customHint, /2 秒即可退出清洁/)
sendControl({ action: 'partial' })
await delay(220)
assert.equal(await customOverlay.locator('.overlay-root').getAttribute('data-visible'), 'false')
assert.equal(await customOverlay.locator('.overlay-root').getAttribute('data-full-held'), 'false')
assert.equal(await customOverlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-hint')).opacity), '1')
assert.equal(await customOverlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-detail')).opacity), '0')
sendControl({ action: 'pressAll' })
await customOverlay.waitForSelector('.overlay-root[data-full-held="true"][data-visible="true"]')
await waitLog((events) => events.some((entry) => entry.type === 'unlocked'), 'custom combo unlock', 5000)
await expectRestored()
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /已退出清洁/)
assert.equal(readEvents().filter((entry) => entry.type === 'quit').length >= 1, true)
await dismissToast()
console.log('PASS custom shortcut session, hold-to-exit and restore')

await openSettings()
await page.locator('.settings-footer .text-button').click()
await waitFor(async () => (await page.locator('.shortcut-current .keycap').allInnerTexts()).join(',') === '左 Shift,右 Shift', 'default shortcut restored')
assert.deepEqual(readSettings().shortcut, ['ShiftLeft', 'ShiftRight'])
await closeSettings()

resetControl()
const spawnBeforeDefault = readEvents().filter((entry) => entry.type === 'spawn').length
await startSession()
const overlay = await getOverlay()
await waitLog((events) => events.filter((entry) => entry.type === 'spawn').length === spawnBeforeDefault + 1 && events.some((entry) => entry.type === 'sleep'), 'default session started')
const defaultSpawn = readEvents().filter((entry) => entry.type === 'spawn').at(-1)
const unlockedBeforeDefault = readEvents().filter((entry) => entry.type === 'unlocked').length
assert.deepEqual(defaultSpawn.keys, ['ShiftLeft', 'ShiftRight'])
await waitAudio('playing')
const restingOverlay = await overlay.evaluate(() => {
  const root = document.querySelector('.overlay-root')
  const hint = document.querySelector('.overlay-hint')
  const detail = document.querySelector('.overlay-detail')
  return {
    hintOpacity: hint ? getComputedStyle(hint).opacity : null,
    detailOpacity: detail ? getComputedStyle(detail).opacity : null,
    hintColor: hint ? getComputedStyle(hint).color : null,
    hintBorder: hint ? getComputedStyle(hint).borderTopWidth : null,
    hintBackground: hint ? getComputedStyle(hint).backgroundColor : null,
    hintShadow: hint ? getComputedStyle(hint).boxShadow : null,
    background: root ? getComputedStyle(root).backgroundColor : null,
    cursors: [root, hint].filter(Boolean).map((node) => getComputedStyle(node).cursor)
  }
})
assert.equal(restingOverlay.hintOpacity, '1')
assert.equal(restingOverlay.detailOpacity, '0')
assert.deepEqual(restingOverlay.cursors, ['none', 'none'])
assert.equal(restingOverlay.background, 'rgb(0, 0, 0)')
assert.notEqual(restingOverlay.hintColor, 'rgb(0, 0, 0)')
assert.equal(restingOverlay.hintBorder, '0px')
assert.equal(restingOverlay.hintBackground, 'rgba(0, 0, 0, 0)')
assert.equal(restingOverlay.hintShadow, 'none')
const hintText = await overlay.locator('.overlay-hint').innerText()
assert.match(hintText, /长按/)
assert.match(hintText, /左 Shift/)
assert.match(hintText, /右 Shift/)
assert.match(hintText, /2 秒即可退出清洁/)
await delay(220)
await overlay.screenshot({ path: path.join(results, '05-lock-hint.png') })
sendControl({ action: 'partial' })
await delay(220)
assert.equal(await overlay.locator('.overlay-root').getAttribute('data-visible'), 'false')
assert.equal(await overlay.locator('.overlay-root').getAttribute('data-full-held'), 'false')
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-hint')).opacity), '1')
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-detail')).opacity), '0')
await overlay.screenshot({ path: path.join(results, '06-lock-partial.png') })
sendControl({ action: 'pressAll' })
await overlay.waitForSelector('.overlay-root[data-full-held="true"][data-visible="true"]')
await delay(520)
const reveal = await overlay.evaluate(() => {
  const hint = document.querySelector('.overlay-hint')
  const detail = document.querySelector('.overlay-detail')
  return {
    hintOpacity: getComputedStyle(hint).opacity,
    detailOpacity: getComputedStyle(detail).opacity,
    detailMotion: getComputedStyle(detail).transitionDuration,
    detailFilter: getComputedStyle(detail).filter
  }
})
assert.equal(reveal.hintOpacity, '0')
assert.equal(reveal.detailOpacity, '1')
assert.notEqual(reveal.detailMotion, '0s')
assert.equal(reveal.detailFilter, 'blur(0px)')
await delay(700)
const countdown = await overlay.evaluate(() => {
  const root = document.querySelector('.overlay-root')
  return { remaining: root?.getAttribute('data-remaining'), number: document.querySelector('.hold-readout__number')?.textContent }
})
const midRemaining = Number(countdown.remaining)
assert.ok(midRemaining > 0.3 && midRemaining < 2, `expected countdown between 0.3 and 2, got ${midRemaining}`)
assert.equal(countdown.number, countdown.remaining)
await overlay.screenshot({ path: path.join(results, '07-lock-countdown.png') })
sendControl({ action: 'release' })
await overlay.waitForFunction(() => document.querySelector('.overlay-root')?.getAttribute('data-visible') === 'false')
await overlay.waitForFunction(() => document.querySelector('.overlay-root')?.getAttribute('data-remaining') === '2.0')
await delay(420)
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-hint')).opacity), '1')
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-detail')).opacity), '0')
assert.equal(await page.locator('.app-shell').getAttribute('data-session-phase'), 'active')
assert.equal(readEvents().filter((entry) => entry.type === 'unlocked').length, unlockedBeforeDefault)
assert.equal(await page.locator('.app-shell').getAttribute('data-audio-state'), 'playing')
await waitLog((events) => events.filter((entry) => entry.type === 'sleep').length >= 2, 'sleep reasserted after release')
sendControl({ action: 'pressAll' })
const holdStart = Date.now()
await overlay.waitForSelector('.overlay-root[data-full-held="true"]')
await waitPhase('idle', 6000)
const holdElapsed = Date.now() - holdStart
assert.ok(holdElapsed >= 1800 && holdElapsed < 3500, `default hold-to-exit should take about 2s, got ${holdElapsed}ms`)
await expectRestored()
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /已退出清洁/)
await dismissToast()
console.log('PASS default shift hold, early release reset, countdown and hold-to-exit')

resetControl()
const countsBeforeAuto = {
  unlocked: readEvents().filter((entry) => entry.type === 'unlocked').length,
  wake: readEvents().filter((entry) => entry.type === 'wake').length,
  quit: readEvents().filter((entry) => entry.type === 'quit').length
}
await startSession()
const autoOverlay = await getOverlay()
const autoStarted = Date.now()
await waitLog((events) => events.some((entry) => entry.type === 'sleep'), 'auto-stop session display off')
await waitAudio('playing')
sendControl({ action: 'partial' })
await delay(220)
assert.equal(await autoOverlay.locator('.overlay-root').getAttribute('data-visible'), 'false')
assert.equal(await autoOverlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-hint')).opacity), '1')
sendControl({ action: 'release' })
await delay(120)
await waitPhase('idle', 19000)
const autoElapsed = Date.now() - autoStarted
assert.ok(autoElapsed >= 14400 && autoElapsed < 18500, `auto-stop should occur around 15s, got ${autoElapsed}ms`)
await expectRestored()
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /清洁已完成，已自动解除锁定并恢复键盘/)
const autoLog = readEvents()
assert.equal(autoLog.filter((entry) => entry.type === 'unlocked').length, countsBeforeAuto.unlocked)
assert.ok(autoLog.filter((entry) => entry.type === 'wake').length > countsBeforeAuto.wake)
assert.ok(autoLog.filter((entry) => entry.type === 'quit').length > countsBeforeAuto.quit)
await screenshot(page, '08-home-complete.png')
await dismissToast()
console.log('PASS automatic 15-second stop, no manual exit required')

resetControl()
await startSession()
await getOverlay()
await waitLog((events) => events.some((entry) => entry.type === 'sleep'), 'crash session ready')
sendControl({ action: 'crash' })
await waitPhase('idle', 4000)
await expectRestored()
await page.waitForSelector('.toast--error')
assert.match(await page.locator('.toast__message').innerText(), /键盘保护组件意外退出/)
await dismissToast()
console.log('PASS unexpected helper exit fail-safe recovery')

controlSeq = 0
writeFileSync(controlPath, JSON.stringify({ seq: 1, action: 'failDisplay' }))
await page.locator('.start-button').click()
await waitPhase('idle', 8000)
await expectRestored()
await page.waitForSelector('.toast--error')
assert.match(await page.locator('.toast__message').innerText(), /无法关闭显示器/)
await dismissToast()
console.log('PASS display failure fail-safe recovery')

const persisted = readSettings()
assert.deepEqual(persisted, { speakerCount: 2, shortcut: ['ShiftLeft', 'ShiftRight'] })
await app.close()
console.log('ALL E2E CHECKS PASSED')
