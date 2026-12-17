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
  throw new Error('Timed out waiting for ' + label)
}
const waitLog = async (predicate, label, timeout = 6000) => {
  let matched = []
  await waitFor(() => {
    const events = readEvents()
    if (!predicate(events)) return false
    matched = events
    return true
  }, 'shield log: ' + label, timeout)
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
await page.waitForFunction(() => document.querySelector('.hero__title')?.textContent === '给电脑，一次清爽护理。')
assert.equal(await page.title(), 'ByteBreeze')
const viewport = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }))
console.log('viewport', JSON.stringify(viewport))
assert.equal(viewport.w, 1180)
assert.equal(viewport.h, 760)

const modeCard = (mode) => page.locator('.mode-card[data-mode="' + mode + '"]')
const isMode = async (mode) => (await modeCard(mode).getAttribute('aria-pressed')) === 'true'
const selectedMode = () => page.locator('.selection-notice').first().getAttribute('data-selected-mode')
const setModes = async (wanted) => {
  if (wanted.includes('sound')) {
    if (!(await isMode('sound'))) await modeCard('sound').click()
  } else {
    if (await isMode('sound')) await modeCard(wanted[0]).click()
    for (const mode of ['keyboard', 'screen']) {
      const want = wanted.includes(mode)
      const has = await isMode(mode)
      if (want !== has) await modeCard(mode).click()
    }
  }
  await delay(80)
  const expected = wanted.includes('sound') ? 'sound' : wanted.includes('keyboard') && wanted.includes('screen') ? 'keyboard-screen' : wanted[0]
  assert.equal(await selectedMode(), expected)
}
const countEvents = (type) => readEvents().filter((entry) => entry.type === type).length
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
const expectIdle = async (expectedWindows = 1) => {
  await waitPhase('idle', 6000)
  await waitFor(async () => (await windowSnapshot()).length === expectedWindows, 'overlay windows closed')
  const windows = await windowSnapshot()
  const main = windows.find((entry) => !entry.url.includes('#overlay'))
  assert.equal(main.visible, true)
}

await page.waitForSelector('dialog.audio-dialog[open]', { timeout: 8000 })
await delay(240)
assert.equal(await isMode('sound'), true)
assert.equal(await isMode('keyboard'), false)
assert.equal(await isMode('screen'), false)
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

await modeCard('keyboard').click()
assert.equal(await isMode('keyboard'), true)
assert.equal(await isMode('screen'), false)
assert.equal(await isMode('sound'), false)
assert.equal(await selectedMode(), 'keyboard')
assert.equal(await page.locator('.speaker-block').count(), 0)
assert.equal(await page.locator('.start-button').isDisabled(), false)
await modeCard('screen').click()
assert.equal(await selectedMode(), 'keyboard-screen')
assert.equal(await isMode('keyboard'), true)
assert.equal(await isMode('screen'), true)
await screenshot(page, '02-modes.png')
await modeCard('sound').click()
assert.equal(await selectedMode(), 'sound')
assert.equal(await isMode('keyboard'), false)
assert.equal(await isMode('screen'), false)
assert.equal(await page.locator('.speaker-block').count(), 1)
await modeCard('keyboard').click()
await modeCard('keyboard').click()
assert.equal(await selectedMode(), 'none')
assert.equal(await page.locator('.start-button').isDisabled(), true)
await modeCard('screen').click()
assert.equal(await selectedMode(), 'screen')
await modeCard('sound').click()
console.log('PASS mode exclusivity: sound alone, keyboard + screen combinable')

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

await setModes(['keyboard'])
resetControl()
const kbSpawnBefore = countEvents('spawn')
const kbSleepBefore = countEvents('sleep')
await page.locator('.start-button').click()
await waitPhase('active', 12000)
await page.waitForSelector('.keyboard-stage', { timeout: 5000 })
const kbSpawnLog = await waitLog((events) => events.filter((entry) => entry.type === 'spawn').length === kbSpawnBefore + 1, 'keyboard helper spawned')
const kbSpawn = kbSpawnLog.filter((entry) => entry.type === 'spawn').at(-1)
assert.deepEqual(kbSpawn.keys, ['ControlLeft', 'KeyK'])
await delay(320)
const kbWindows = await windowSnapshot()
assert.equal(kbWindows.length, 1)
assert.equal(kbWindows[0].visible, true)
assert.equal(countEvents('sleep'), kbSleepBefore)
assert.equal(await page.locator('.keyboard-stage').getAttribute('data-full-held'), 'false')
assert.match(await page.locator('.keyboard-stage__desc').innerText(), /屏幕保持点亮/)
sendControl({ action: 'partial' })
await waitFor(async () => (await page.locator('.keyboard-stage').getAttribute('data-pressed-count')) === '1', 'partial progress in app window')
assert.match(await page.locator('.keyboard-stage__status').innerText(), /部分按键/)
sendControl({ action: 'pressAll' })
await page.waitForSelector('.keyboard-stage[data-full-held="true"]', { timeout: 3000 })
await delay(350)
const kbCount = Number(await page.locator('.keyboard-stage__count').innerText())
assert.ok(kbCount > 0.2 && kbCount < 2.0, 'in-app keyboard countdown should decrease')
await screenshot(page, '05-keyboard-mode.png')
await waitLog((events) => events.some((entry) => entry.type === 'unlocked'), 'keyboard unlocked', 5000)
await expectIdle()
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /已退出键盘清洁/)
assert.equal(countEvents('sleep'), kbSleepBefore)
await dismissToast()
console.log('PASS keyboard-only in-app mode: screen stays on, countdown, hold-to-exit')

await openSettings()
await page.locator('.settings-footer .text-button').click()
await waitFor(async () => (await page.locator('.shortcut-current .keycap').allInnerTexts()).join(',') === '左 Shift,右 Shift', 'default shortcut restored')
assert.deepEqual(readSettings().shortcut, ['ShiftLeft', 'ShiftRight'])
await closeSettings()

await setModes(['keyboard', 'screen'])
resetControl()
const comboWindowBefore = countEvents('spawn')
const comboSleepBefore = countEvents('sleep')
await page.locator('.start-button').click()
await waitPhase('active', 12000)
const overlay = await getOverlay()
await waitLog((events) => events.filter((entry) => entry.type === 'spawn').length === comboWindowBefore + 1 && events.filter((entry) => entry.type === 'sleep').length > comboSleepBefore, 'combined session spawned and display off')
assert.equal(await overlay.locator('.overlay-root').getAttribute('data-mode'), 'keyboard-screen')
const defaultSpawn = readEvents().filter((entry) => entry.type === 'spawn').at(-1)
assert.deepEqual(defaultSpawn.keys, ['ShiftLeft', 'ShiftRight'])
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
assert.match(hintText, /左 Shift/)
assert.match(hintText, /右 Shift/)
assert.match(hintText, /2 秒即可退出清洁/)
await delay(220)
await screenshot(overlay, '06-lock-hint.png')
sendControl({ action: 'partial' })
await delay(220)
assert.equal(await overlay.locator('.overlay-root').getAttribute('data-visible'), 'false')
assert.equal(await overlay.locator('.overlay-root').getAttribute('data-full-held'), 'false')
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-hint')).opacity), '1')
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-detail')).opacity), '0')
await screenshot(overlay, '06-lock-partial.png')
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
await delay(650)
const countdown = await overlay.evaluate(() => {
  const root = document.querySelector('.overlay-root')
  return { remaining: root?.getAttribute('data-remaining'), number: document.querySelector('.hold-readout__number')?.textContent }
})
const midRemaining = Number(countdown.remaining)
assert.ok(midRemaining > 0.2 && midRemaining < 2, 'combined countdown should be between 0.2 and 2')
assert.equal(countdown.number, countdown.remaining)
await screenshot(overlay, '07-lock-countdown.png')
sendControl({ action: 'release' })
await overlay.waitForFunction(() => document.querySelector('.overlay-root')?.getAttribute('data-visible') === 'false')
await overlay.waitForFunction(() => document.querySelector('.overlay-root')?.getAttribute('data-remaining') === '2.0')
await delay(420)
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-hint')).opacity), '1')
assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector('.overlay-detail')).opacity), '0')
assert.equal(await page.locator('.app-shell').getAttribute('data-session-phase'), 'active')
await waitLog((events) => events.filter((entry) => entry.type === 'sleep').length >= comboSleepBefore + 2, 'sleep reasserted after release')
sendControl({ action: 'pressAll' })
const holdStart = Date.now()
await overlay.waitForSelector('.overlay-root[data-full-held="true"]')
await waitPhase('idle', 6000)
const holdElapsed = Date.now() - holdStart
assert.ok(holdElapsed >= 1800 && holdElapsed < 3500, 'combined hold-to-exit should take about 2s')
await expectIdle()
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /已退出清洁，键盘和屏幕已恢复/)
await dismissToast()
console.log('PASS keyboard + screen combined: black screen, keyboard lock, smooth countdown')

await setModes(['screen'])
resetControl()
const screenSpawnBefore = countEvents('spawn')
const screenSleepBefore = countEvents('sleep')
await page.locator('.start-button').click()
await waitPhase('active', 12000)
const screenOverlay = await getOverlay()
assert.equal(await screenOverlay.locator('.overlay-root').getAttribute('data-mode'), 'screen')
assert.equal(await screenOverlay.locator('.overlay-screen-hint').innerText(), '按任意键或点击鼠标退出屏幕清洁')
await delay(280)
assert.equal(countEvents('spawn'), screenSpawnBefore)
assert.equal(countEvents('sleep'), screenSleepBefore)
const screenWindows = await windowSnapshot()
assert.equal(screenWindows.find((entry) => !entry.url.includes('#overlay')).visible, false)
assert.equal(screenWindows.find((entry) => entry.url.includes('#overlay')).visible, true)
await screenshot(screenOverlay, '08-screen-mode.png')
await screenOverlay.mouse.click(420, 320)
await expectIdle()
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /已退出屏幕清洁/)
assert.equal(countEvents('spawn'), screenSpawnBefore)
assert.equal(countEvents('sleep'), screenSleepBefore)
await dismissToast()
console.log('PASS screen-only mode: black overlay, no keyboard lock, click to exit')

await setModes(['sound'])
resetControl()
const soundSpawnBefore = countEvents('spawn')
const soundSleepBefore = countEvents('sleep')
const soundStart = Date.now()
await page.locator('.start-button').click()
await waitPhase('active', 12000)
await waitAudio('playing')
await page.waitForSelector('[data-sound-running="true"]')
await page.waitForSelector('.start-button--stop')
assert.equal(await page.locator('.app-shell').getAttribute('data-session-mode'), 'sound')
const soundWindows = await windowSnapshot()
assert.equal(soundWindows.length, 1)
assert.equal(soundWindows[0].visible, true)
await delay(400)
assert.equal(countEvents('spawn'), soundSpawnBefore)
assert.equal(countEvents('sleep'), soundSleepBefore)
await screenshot(page, '09-sound-running.png')
await waitPhase('idle', 19000)
const soundElapsed = Date.now() - soundStart
assert.ok(soundElapsed >= 14400 && soundElapsed < 18500, 'sound-only cleaning should auto-stop around 15s')
await waitAudio('stopped')
await expectIdle()
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /声音清洁已完成，已自动停止/)
assert.equal(countEvents('spawn'), soundSpawnBefore)
assert.equal(countEvents('sleep'), soundSleepBefore)
await screenshot(page, '10-home-complete.png')
await dismissToast()
console.log('PASS sound-only mode: no keyboard lock, no blackout, 15s auto-stop')

resetControl()
const stopSpawnBefore = countEvents('spawn')
await page.locator('.start-button').click()
await waitPhase('active', 12000)
await waitAudio('playing')
await page.locator('.start-button--stop').click()
await expectIdle()
await waitAudio('stopped')
await page.waitForSelector('.toast--success')
assert.match(await page.locator('.toast__message').innerText(), /已停止声音清洁/)
assert.equal(countEvents('spawn'), stopSpawnBefore)
await dismissToast()
console.log('PASS sound-only early stop button')

await setModes(['keyboard'])
resetControl()
const crashSpawnBefore = countEvents('spawn')
await page.locator('.start-button').click()
await waitPhase('active', 12000)
await page.waitForSelector('.keyboard-stage')
await waitLog((events) => events.filter((entry) => entry.type === 'spawn').length === crashSpawnBefore + 1, 'crash helper spawned')
sendControl({ action: 'crash' })
await expectIdle()
await page.waitForSelector('.toast--error')
assert.match(await page.locator('.toast__message').innerText(), /键盘保护组件意外退出/)
await dismissToast()
console.log('PASS keyboard helper crash fail-safe recovery')

await setModes(['keyboard', 'screen'])
resetControl()
sendControl({ action: 'failDisplay' })
await page.locator('.start-button').click()
await expectIdle()
await page.waitForSelector('.toast--error')
assert.match(await page.locator('.toast__message').innerText(), /无法关闭显示器/)
await dismissToast()
console.log('PASS combined display failure fail-safe recovery')

const persisted = readSettings()
assert.deepEqual(persisted, { speakerCount: 2, shortcut: ['ShiftLeft', 'ShiftRight'] })
await app.close()
console.log('ALL E2E CHECKS PASSED')
