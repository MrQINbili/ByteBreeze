import { useCallback, useEffect, useRef, useState } from 'react'
import type { AudioStatus, BootstrapState, OverlayProgress, SessionPhase, ShieldStatus } from '../shared/protocol'
import { CLEANING_MODE_LABEL, deriveCleaningMode, type CleaningFeature, type CleaningMode } from '../shared/cleaning-modes'
import { DEFAULT_SETTINGS, HOLD_DURATION_MS, CLEANING_DURATION_MS } from '../shared/constants'
import type { Settings, SpeakerCount } from '../shared/shortcut'
import { PLATFORM_LABEL, SPEAKER_OPTIONS } from '../shared/speakers'
import { shortcutText } from '../shared/tokens'
import { BrandMark } from './components/BrandMark'
import { AudioDialog } from './components/AudioDialog'
import { Icon, type IconName } from './components/Icon'
import { Keycaps } from './components/Keycaps'
import { SettingsDialog } from './components/SettingsDialog'
import { SpeakerIllustration } from './components/SpeakerIllustration'
import { CleaningAudioEngine } from './audio/cleaning-audio'
import { useAnimatedHeight } from './use-animated-height'

type AudioState = 'idle' | 'ready' | 'playing' | 'stopping' | 'stopped' | 'error'
type ToastState = { kind: 'success' | 'error'; message: string }
type BannerSpec = {
  key: string
  tone: 'permission' | 'blocked' | 'running'
  role: 'alert' | 'status'
  icon: IconName
  title: string
  body: string
  action?: { label: string; disabled: boolean; onClick: () => void }
}
type AudioController = Pick<CleaningAudioEngine, 'prepare' | 'play' | 'stop' | 'stopImmediately' | 'dispose'>

class SilentAudioEngine implements AudioController {
  prepare(): void {}
  async play(): Promise<void> {}
  async stop(): Promise<void> {}
  stopImmediately(): void {}
  async dispose(): Promise<void> {}
}

const INITIAL_SHIELD: ShieldStatus = { available: true, needsPermission: false }
const INITIAL_AUDIO: AudioStatus = { available: true, muted: false, supported: true }
const MODE_OPTIONS: Array<{ feature: CleaningFeature; title: string; tagline: string; description: string; badge: string; icon: IconName }> = [
  { feature: 'keyboard', title: '键盘清洁', tagline: '锁键盘 · 不黑屏', description: '在应用内屏蔽键盘输入，屏幕保持点亮；可与屏幕清洁一起选择。', badge: '可组合', icon: 'keyboard' },
  { feature: 'screen', title: '屏幕清洁', tagline: '纯黑覆盖 · 保持点亮', description: '用纯黑覆盖层清洁屏幕；单独进行时不锁键盘，可与键盘清洁一起选择。', badge: '可组合', icon: 'monitor' },
  { feature: 'sound', title: '声音清洁', tagline: '扬声器护理 · 仅单独', description: '播放 15 秒低频清洁声波并自动停止；不能与键盘或屏幕清洁同时选择。', badge: '仅单独', icon: 'wave' }
]

export function App() {
  const [boot, setBoot] = useState<BootstrapState | null>(null)
  const [settings, setSettings] = useState<Settings>({ speakerCount: DEFAULT_SETTINGS.speakerCount as SpeakerCount, shortcut: [...DEFAULT_SETTINGS.shortcut] })
  const [phase, setPhase] = useState<SessionPhase>('idle')
  const [shield, setShield] = useState<ShieldStatus>(INITIAL_SHIELD)
  const [audioStatus, setAudioStatus] = useState<AudioStatus>(INITIAL_AUDIO)
  const [audioDialogOpen, setAudioDialogOpen] = useState(false)
  const [audioBusy, setAudioBusy] = useState(false)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [threeConfirmed, setThreeConfirmed] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [starting, setStarting] = useState(false)
  const [shieldBusy, setShieldBusy] = useState(false)
  const [audioState, setAudioState] = useState<AudioState>('idle')
  const [selectedFeatures, setSelectedFeatures] = useState<CleaningFeature[]>(['sound'])
  const [sessionMode, setSessionMode] = useState<CleaningMode | null>(null)
  const [progress, setProgress] = useState<OverlayProgress>({ pressed: [], remainingMs: HOLD_DURATION_MS, holdMs: HOLD_DURATION_MS })
  const audioRef = useRef<AudioController | null>(null)
  const audioPlayingRef = useRef(false)
  const settingsRef = useRef(settings)
  const previousPhaseRef = useRef<SessionPhase>('idle')
  const audioPromptedRef = useRef(false)

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  const showToast = useCallback((kind: ToastState['kind'], message: string) => {
    setToast({ kind, message })
  }, [])

  const refreshShield = useCallback(async () => {
    try {
      const status = await window.bytebreeze.checkShield()
      setShield(status)
    } catch {}
  }, [])

  const refreshAudio = useCallback(async () => {
    try {
      const status = await window.bytebreeze.checkAudio()
      setAudioStatus(status)
      if (status.supported !== false && (status.muted || !status.available)) {
        if (!audioPromptedRef.current) {
          audioPromptedRef.current = true
          setAudioError(null)
          setAudioDialogOpen(true)
        }
      } else if (status.available && !status.muted) {
        audioPromptedRef.current = false
      }
    } catch {}
  }, [])

  useEffect(() => {
    let active = true
    const offState = window.bytebreeze.onSessionState((state) => {
      if (!active) return
      setPhase(state.phase)
      setSessionMode(state.mode)
      if (state.phase === 'idle' || state.phase === 'preparing') {
        setProgress({ pressed: [], remainingMs: state.holdMs, holdMs: state.holdMs })
      }
      if (state.phase === 'idle') setStarting(false)
    })
    const offProgress = window.bytebreeze.onSessionProgress((next) => {
      if (active) setProgress(next)
    })
    const offResult = window.bytebreeze.onSessionResult((result) => {
      if (!active) return
      setStarting(false)
      setPhase('idle')
      setSessionMode(null)
      setProgress({ pressed: [], remainingMs: HOLD_DURATION_MS, holdMs: HOLD_DURATION_MS })
      showToast(result.kind === 'error' ? 'error' : 'success', result.message)
    })
    void window.bytebreeze.getBootstrap().then((state) => {
      if (!active) return
      setBoot(state)
      setSettings(state.settings)
      setShield(state.shield)
      setPhase(state.session.phase)
      setSessionMode(state.session.mode)
      setProgress({ pressed: [], remainingMs: state.holdMs, holdMs: state.holdMs })
      setAudioStatus(state.audio)
      if (state.audio.supported !== false && (state.audio.muted || !state.audio.available)) {
        audioPromptedRef.current = true
        setAudioDialogOpen(true)
      }
      if (!audioRef.current) audioRef.current = state.audioMuted ? new SilentAudioEngine() : new CleaningAudioEngine()
    }).catch(() => {
      if (active) showToast('error', '应用初始化失败，请重新打开 ByteBreeze。')
    })
    return () => {
      active = false
      offState()
      offProgress()
      offResult()
      void audioRef.current?.dispose()
    }
  }, [showToast])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!boot || !shield.needsPermission) return
    const onFocus = () => { void refreshShield() }
    window.addEventListener('focus', onFocus)
    const timer = window.setInterval(() => { void refreshShield() }, 2500)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.clearInterval(timer)
    }
  }, [boot, shield.needsPermission, refreshShield])

  useEffect(() => {
    if (!boot) return
    const onFocus = () => {
      void refreshShield()
      void refreshAudio()
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [boot, refreshShield, refreshAudio])

  useEffect(() => {
    const previous = previousPhaseRef.current
    previousPhaseRef.current = phase
    const engine = audioRef.current
    if (!engine) return
    if (phase === 'active' && previous !== 'active' && sessionMode === 'sound') {
      audioPlayingRef.current = true
      setAudioState('playing')
      void engine.play(settingsRef.current.speakerCount).catch(() => {
        audioPlayingRef.current = false
        setAudioState('error')
        window.bytebreeze.notifyAudioStopped()
      })
    } else if (phase !== 'active' && audioPlayingRef.current) {
      audioPlayingRef.current = false
      setAudioState('stopping')
      void engine.stop().then(() => {
        setAudioState('stopped')
        window.bytebreeze.notifyAudioStopped()
      })
    }
  }, [phase, sessionMode])

  const selectSpeaker = async (count: SpeakerCount) => {
    if (starting || phase !== 'idle' || !boot) return
    setThreeConfirmed(false)
    try {
      const result = await window.bytebreeze.updateSettings({ speakerCount: count })
      if (result.ok && result.settings) setSettings(result.settings)
      else showToast('error', result.message ?? '设置保存失败')
    } catch {
      showToast('error', '设置保存失败，请重试。')
    }
  }

  const toggleFeature = (feature: CleaningFeature) => {
    if (starting || phase !== 'idle' || !boot) return
    setThreeConfirmed(false)
    setSelectedFeatures((previous) => {
      if (feature === 'sound') return ['sound']
      const next = previous.filter((item) => item !== 'sound')
      if (next.includes(feature)) return next.filter((item) => item !== feature)
      return [...next, feature]
    })
  }

  const saveShortcut = async (shortcut: string[]) => {
    try {
      const result = await window.bytebreeze.updateSettings({ shortcut })
      if (result.ok && result.settings) {
        setSettings(result.settings)
        return { ok: true }
      }
      return { ok: false, message: result.message ?? '快捷键保存失败' }
    } catch {
      return { ok: false, message: '快捷键保存失败，请重试。' }
    }
  }

  const handleShieldRequest = async () => {
    setShieldBusy(true)
    try {
      const result = await window.bytebreeze.requestShieldPermission()
      if (!result.ok) showToast('error', result.message ?? '无法打开系统设置')
      else showToast('success', '已打开系统设置，开启权限后回到这里即可。')
    } catch {
      showToast('error', '无法打开系统设置，请手动前往隐私设置。')
    } finally {
      setShieldBusy(false)
    }
  }

  const closeAudioDialog = () => {
    if (audioBusy) return
    setAudioDialogOpen(false)
    setAudioError(null)
    audioPromptedRef.current = true
  }

  const handleEnableAudio = async () => {
    setAudioBusy(true)
    setAudioError(null)
    try {
      const result = await window.bytebreeze.enableAudio()
      if (result.ok && result.available && !result.muted) {
        setAudioStatus((previous) => ({
          ...previous,
          available: true,
          muted: false,
          deviceName: result.deviceName ?? previous.deviceName,
          message: undefined
        }))
        setAudioDialogOpen(false)
        audioPromptedRef.current = false
        showToast('success', '扬声器已开启，静默检测通过。')
      } else {
        if (!result.available) setAudioStatus((previous) => ({ ...previous, available: false, muted: false, message: result.message }))
        setAudioError(result.message ?? '无法开启扬声器，请手动检查系统声音设置。')
      }
    } catch {
      setAudioError('静默检测失败，请稍后重试。')
    } finally {
      setAudioBusy(false)
    }
  }

  const handleStart = async () => {
    if (starting || phase !== 'idle' || !boot) return
    const mode = deriveCleaningMode(selectedFeatures)
    if (!mode) {
      showToast('error', '请至少选择一种清洁方式。')
      return
    }
    const usesKeyboard = mode === 'keyboard' || mode === 'keyboard-screen'
    const usesSound = mode === 'sound'
    if (usesKeyboard && !shield.available) {
      showToast('error', shield.needsPermission ? '请先开启辅助功能权限。' : shield.message ?? '当前环境无法开始清洁。')
      return
    }
    if (usesSound && settings.speakerCount === 3 && !threeConfirmed) {
      showToast('error', '三扬声器音量更高，请先勾选确认后再开始。')
      return
    }
    setStarting(true)
    if (usesSound) {
      try {
        const latestAudio = await window.bytebreeze.checkAudio()
        setAudioStatus(latestAudio)
        if (latestAudio.supported !== false && (latestAudio.muted || !latestAudio.available)) {
          setStarting(false)
          audioPromptedRef.current = true
          setAudioError(null)
          setAudioDialogOpen(true)
          return
        }
      } catch {}
      audioRef.current?.prepare()
      setAudioState('ready')
    }
    try {
      const result = await window.bytebreeze.startSession(mode)
      if (!result.ok) {
        setStarting(false)
        if (usesSound) {
          audioRef.current?.stopImmediately()
          setAudioState('idle')
        }
        showToast('error', result.message ?? '无法开始清洁，请重试。')
        void refreshShield()
      }
    } catch {
      setStarting(false)
      if (usesSound) {
        audioRef.current?.stopImmediately()
        setAudioState('idle')
      }
      showToast('error', '无法开始清洁，请检查权限或重新打开应用。')
      void refreshShield()
    }
  }

  const handleStopSound = async () => {
    if (phase !== 'active' || sessionMode !== 'sound') return
    try {
      const result = await window.bytebreeze.stopSession()
      if (!result.ok) showToast('error', result.message ?? '无法停止声音清洁，请稍后重试。')
    } catch {
      showToast('error', '无法停止声音清洁，请稍后重试。')
    }
  }

  const selectedMode = deriveCleaningMode(selectedFeatures)
  const soundSelected = selectedFeatures.includes('sound')
  const keyboardSelected = selectedFeatures.includes('keyboard')
  const screenSelected = selectedFeatures.includes('screen')
  const busy = starting || phase !== 'idle'
  const threeLocked = soundSelected && settings.speakerCount === 3 && !threeConfirmed
  const audioReady = audioStatus.supported === false || (audioStatus.available && !audioStatus.muted)
  const holdSeconds = Math.round((boot?.holdMs ?? HOLD_DURATION_MS) / 1000)
  const durationSeconds = Math.round((boot?.durationMs ?? CLEANING_DURATION_MS) / 1000)
  const soundRunning = sessionMode === 'sound' && phase === 'active'
  const exitCardMode = soundSelected ? 'sound' : keyboardSelected ? 'keyboard' : screenSelected ? 'screen' : 'none'
  const selectionPanelRef = useAnimatedHeight<HTMLElement>([selectedMode, soundSelected, settings.speakerCount, holdSeconds, boot?.platform])
  const flowCardRef = useAnimatedHeight<HTMLElement>([selectedMode, settings.speakerCount, holdSeconds, durationSeconds])
  const exitCardRef = useAnimatedHeight<HTMLElement>([exitCardMode, settings.shortcut.join('+'), holdSeconds, durationSeconds])
  let activeBanner: BannerSpec | null = null
  if (!shield.available && keyboardSelected) {
    activeBanner = shield.needsPermission ? {
      key: 'shield-permission', tone: 'permission', role: 'alert', icon: 'shield',
      title: '开启辅助功能权限', body: '在系统设置中开启 ByteBreezeShield 的辅助功能权限，返回后会自动检查。',
      action: { label: shieldBusy ? '正在打开…' : '去开启', disabled: shieldBusy, onClick: () => { void handleShieldRequest() } }
    } : {
      key: 'shield-blocked', tone: 'blocked', role: 'alert', icon: 'warning',
      title: '当前环境无法锁定键盘', body: shield.message ?? '请重新打开 ByteBreeze。'
    }
  } else if (soundSelected && !audioReady && !audioDialogOpen) {
    activeBanner = {
      key: audioStatus.available ? 'audio-muted' : 'audio-unavailable', tone: 'permission', role: 'status',
      icon: audioStatus.available ? 'volume' : 'warning',
      title: audioStatus.available ? '扬声器处于静音状态' : '未检测到可用的扬声器',
      body: audioStatus.available ? '开启后会先进行无声检测，不会播放任何声音。' : audioStatus.message ?? '请连接或启用系统输出设备后重新检测。',
      action: {
        label: audioStatus.available ? '开启并检测' : '重新检测', disabled: false,
        onClick: () => {
          if (audioStatus.available) {
            setAudioError(null)
            setAudioDialogOpen(true)
          } else {
            void refreshAudio()
          }
        }
      }
    }
  } else if (soundRunning) {
    activeBanner = {
      key: 'sound-running', tone: 'running', role: 'status', icon: 'volume',
      title: '声音清洁进行中', body: `声音独立运行，不会锁定键盘，也不会让屏幕黑屏；${durationSeconds} 秒后自动停止。`
    }
  }

  if (!boot) {
    return (
      <div className="boot-screen">
        <BrandMark />
        <span>正在准备…</span>
      </div>
    )
  }

  const canStart = !busy && selectedMode !== null && (!keyboardSelected || shield.available) && (!soundSelected || (audioReady && !threeLocked))
  const activeOption = SPEAKER_OPTIONS.find((option) => option.count === settings.speakerCount) ?? SPEAKER_OPTIONS[1]
  const activeKeyboardOnly = sessionMode === 'keyboard' && phase !== 'idle'
  const buttonLabel = soundRunning ? '停止声音清洁' : busy ? (phase === 'preparing' ? '正在准备…' : '清洁进行中') : '开始清洁'
  const statusClass = shield.available ? 'is-ready' : shield.needsPermission ? 'is-waiting' : 'is-blocked'
  const statusTitle = shield.available ? '准备就绪' : shield.needsPermission ? '等待授权' : '环境受限'
  const waveSummary = settings.speakerCount === 1 ? '单路柔和声波' : settings.speakerCount === 2 ? '双路交替声波' : '三路叠加声波'
  const modeTitle = selectedMode ? CLEANING_MODE_LABEL[selectedMode] : '未选择'
  const heroBadge = selectedMode === 'sound' ? `${durationSeconds} 秒自动停止` : selectedMode === 'keyboard' ? '应用内长按退出' : selectedMode === 'screen' ? '任意键或点击退出' : selectedMode === 'keyboard-screen' ? '长按快捷键退出' : '请选择清洁方式'
  const flowSteps = selectedMode === 'sound' ? [
    { title: '播放清洁声波', detail: `低频脉冲持续 ${durationSeconds} 秒，声音独立运行` },
    { title: '自动停止', detail: '15 秒后自动停止，也可手动停止' },
    { title: '不锁定设备', detail: '不锁键盘，不黑屏，其他操作照常' }
  ] : selectedMode === 'keyboard-screen' ? [
    { title: '黑屏并锁定键盘', detail: '覆盖所有显示器，暂时屏蔽键盘输入' },
    { title: '长按退出', detail: `同时按住快捷键 ${holdSeconds} 秒即可退出` },
    { title: '自动恢复', detail: '屏幕亮起，键盘与鼠标恢复' }
  ] : selectedMode === 'keyboard' ? [
    { title: '进入键盘清洁模式', detail: '在应用内屏蔽键盘输入，屏幕保持点亮' },
    { title: '长按退出', detail: `同时按住快捷键 ${holdSeconds} 秒即可退出` },
    { title: '自动恢复', detail: '键盘与鼠标恢复，返回主界面' }
  ] : selectedMode === 'screen' ? [
    { title: '进入屏幕清洁', detail: '所有显示器显示纯黑覆盖层，不锁键盘' },
    { title: '任意键或点击退出', detail: '按任意键或点击鼠标即可退出' },
    { title: '自动恢复', detail: '关闭覆盖层，返回主界面' }
  ] : [
    { title: '选择清洁方式', detail: '至少选择键盘、屏幕或声音清洁之一' }
  ]
  const keyboardFullHeld = settings.shortcut.every((token) => progress.pressed.includes(token))
  const keyboardHold = Math.max(1, boot.holdMs)
  const keyboardRemainingMs = keyboardFullHeld ? Math.max(0, Math.min(keyboardHold, progress.remainingMs)) : keyboardHold
  const keyboardRemaining = (keyboardRemainingMs / 1000).toFixed(1)
  const keyboardProgressPercent = keyboardFullHeld ? Math.max(0, Math.min(100, (1 - keyboardRemainingMs / keyboardHold) * 100)) : 0

  return (
    <div className={`app-shell platform-${boot.platform}`} data-session-phase={phase} data-session-mode={sessionMode ?? 'none'} data-audio-state={audioState}>
      <aside className="sidebar">
        <div className="sidebar__drag" aria-hidden="true" />
        <div className="brand">
          <BrandMark />
          <div className="brand__text">
            <span className="brand__name">ByteBreeze</span>
            <span className="brand__sub">桌面清洁护理</span>
          </div>
        </div>
        <nav className="sidebar__nav" aria-label="主导航">
          <button type="button" className="nav-item is-active" aria-current="page">
            <Icon name="wave" size="sm" />
            <span>清洁</span>
          </button>
          <button type="button" className="nav-item" disabled={busy} onClick={() => setDialogOpen(true)}>
            <Icon name="keyboard" size="sm" />
            <span>退出快捷键</span>
          </button>
        </nav>
        <div className={`sidebar__status ${statusClass}`}>
          <span className="status-dot" aria-hidden="true" />
          <div className="sidebar__status-copy">
            <span key={statusTitle} className="sidebar__status-title">{statusTitle}</span>
            <span className="sidebar__status-sub">{PLATFORM_LABEL[boot.platform]} · v{boot.version}</span>
          </div>
        </div>
      </aside>

      <div className="dragbar" aria-hidden="true" />
      {boot.platform !== 'darwin' && (
        <div className="window-controls">
          <button type="button" className="window-control" aria-label="最小化窗口" disabled={busy} onClick={() => window.bytebreeze.minimizeWindow()}>
            <Icon name="minimize" size="sm" />
          </button>
          <button type="button" className="window-control window-control--close" aria-label="关闭窗口" disabled={busy} onClick={() => window.bytebreeze.closeWindow()}>
            <Icon name="close" size="sm" />
          </button>
        </div>
      )}

      <main className="main-scroll">
        {activeKeyboardOnly ? (
          <div className="keyboard-stage" data-keyboard-mode="true" data-full-held={keyboardFullHeld ? 'true' : 'false'} data-pressed-count={progress.pressed.length}>
            <span className="keyboard-stage__icon"><Icon name="keyboard" size="lg" /></span>
            <p className="eyebrow">键盘清洁</p>
            <h1 className="keyboard-stage__title">键盘清洁模式</h1>
            <p className="keyboard-stage__desc">键盘已暂时锁定，屏幕保持点亮。请先完成键盘清洁，完成后同时长按下方快捷键 {holdSeconds} 秒即可退出。</p>
            <div className="keyboard-stage__keys">
              <Keycaps tokens={settings.shortcut} platform={boot.platform} size="md" />
            </div>
            <div className={'keyboard-stage__status' + (keyboardFullHeld ? ' is-holding' : '')} role="status" aria-live="polite">
              {phase === 'preparing' ? (
                <span>正在进入键盘清洁模式…</span>
              ) : keyboardFullHeld ? (
                <>
                  <div className="keyboard-stage__count-row">
                    <span className="keyboard-stage__count">{keyboardRemaining}</span>
                    <span className="keyboard-stage__unit">秒</span>
                  </div>
                  <div className="keyboard-stage__bar" aria-hidden="true"><span style={{ width: keyboardProgressPercent + '%' }} /></div>
                  <span className="keyboard-stage__hint">继续按住，达到 {holdSeconds} 秒后自动退出</span>
                </>
              ) : progress.pressed.length > 0 ? (
                <span>已按下部分按键，请同时按住全部退出按键</span>
              ) : (
                <span>同时按住全部退出按键 {holdSeconds} 秒即可退出</span>
              )}
            </div>
          </div>
        ) : (
        <div className="main-inner">
          <header className="hero">
            <div className="hero__copy">
              <p className="eyebrow">桌面清洁护理</p>
              <h1 className="hero__title">给电脑，一次清爽护理。</h1>
              <p className="hero__subtitle">按需选择键盘、屏幕或声音清洁，每一项都清楚分开。</p>
            </div>
            <div className="hero__badge">
              <Icon name="clock" size="sm" />
              <span key={heroBadge} className="hero__badge-label">{heroBadge}</span>
            </div>
          </header>

          <AnimatedBanner banner={activeBanner} />

          <div className="workspace">
            <section ref={selectionPanelRef} className="selection-panel" aria-labelledby="mode-heading">
              <div className="section-head">
                <div>
                  <h2 id="mode-heading">选择清洁方式</h2>
                  <p>键盘和屏幕可以单独或一起清洁；声音清洁只能单独进行。</p>
                </div>
              </div>

              <div className="mode-grid" role="group" aria-label="清洁方式">
                {MODE_OPTIONS.map((option) => {
                  const selected = selectedFeatures.includes(option.feature)
                  return (
                    <button
                      key={option.feature}
                      type="button"
                      className={'mode-card' + (selected ? ' is-selected' : '')}
                      data-mode={option.feature}
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => toggleFeature(option.feature)}
                    >
                      <span className="mode-card__top">
                        <span className="mode-card__icon"><Icon name={option.icon} size="md" /></span>
                        <span className="mode-card__badge">{option.badge}</span>
                      </span>
                      <span className="mode-card__title">{option.title}</span>
                      <span className="mode-card__tagline">{option.tagline}</span>
                      <span className="mode-card__desc">{option.description}</span>
                      <span className="mode-card__check" aria-hidden="true"><Icon name="check" size="sm" /></span>
                    </button>
                  )
                })}
              </div>

              <div className={'selection-notice' + (selectedMode ? '' : ' is-warning')} aria-live="polite" data-selected-mode={selectedMode ?? 'none'}>
                {!selectedMode ? (
                  <div key="none" className="quiet-tip"><Icon name="warning" size="sm" /><span>请至少选择一种清洁方式。</span></div>
                ) : selectedMode === 'sound' ? (
                  <div key="sound" className="quiet-tip"><Icon name="volume" size="sm" /><span>声音清洁只单独进行，不会锁定键盘或让屏幕黑屏。</span></div>
                ) : selectedMode === 'keyboard' ? (
                  <div key="keyboard" className="quiet-tip"><Icon name="keyboard" size="sm" /><span>键盘清洁在应用内进行，屏幕保持点亮；同时长按退出快捷键 {holdSeconds} 秒即可退出。</span></div>
                ) : selectedMode === 'screen' ? (
                  <div key="screen" className="quiet-tip"><Icon name="monitor" size="sm" /><span>屏幕清洁只显示纯黑覆盖层，不锁定键盘；按任意键或点击鼠标即可退出。</span></div>
                ) : (
                  <div key="keyboard-screen" className="quiet-tip"><Icon name="monitor" size="sm" /><span>已选择键盘 + 屏幕组合：开始后屏幕会变黑并锁定键盘，长按退出快捷键 {holdSeconds} 秒即可退出。</span></div>
                )}
              </div>

              {soundSelected && (
                <div className="speaker-block" data-sound-options="true">
                  <div className="section-head section-head--sub">
                    <div>
                      <h2>选择扬声器数量</h2>
                      <p>仅用于声音清洁，声音清洁不会锁定键盘或关闭屏幕。</p>
                    </div>
                  </div>
                  <div className="speaker-grid" role="group" aria-label="扬声器数量">
                    {SPEAKER_OPTIONS.map((option) => {
                      const selected = settings.speakerCount === option.count
                      return (
                        <button
                          key={option.count}
                          type="button"
                          className={'speaker-option' + (selected ? ' is-selected' : '') + (option.caution ? ' speaker-option--caution' : '')}
                          aria-pressed={selected}
                          disabled={busy}
                          onClick={() => { void selectSpeaker(option.count) }}
                        >
                          <span className="speaker-option__top">
                            <span className="speaker-option__art"><SpeakerIllustration count={option.count} /></span>
                            {option.badge && <span className={'option-badge' + (option.caution ? ' option-badge--caution' : '')}>{option.badge}</span>}
                          </span>
                          <span className="speaker-option__title">{option.title}</span>
                          <span className="speaker-option__tagline">{option.tagline}</span>
                          <span className="speaker-option__desc">{option.description}</span>
                          <span className="speaker-option__check" aria-hidden="true"><Icon name="check" size="sm" /></span>
                        </button>
                      )
                    })}
                  </div>
                  <div className={'selection-notice' + (settings.speakerCount === 3 ? ' is-warning' : '')} aria-live="polite">
                    {settings.speakerCount === 3 ? (
                      <div key="speaker-warning" className="warning-box">
                        <span className="warning-box__icon"><Icon name="warning" size="sm" /></span>
                        <div className="warning-box__copy">
                          <strong>三扬声器会让音量明显叠加</strong>
                          <span>建议优先选择双扬声器。若仍要继续，请先确认。</span>
                        </div>
                        <label className="confirm-check">
                          <input type="checkbox" checked={threeConfirmed} disabled={busy} onChange={(event) => setThreeConfirmed(event.target.checked)} />
                          <span className="confirm-check__box" aria-hidden="true"><Icon name="check" size="sm" /></span>
                          <span>我已了解</span>
                        </label>
                      </div>
                    ) : (
                      <div key="speaker-tip" className="quiet-tip">
                        <Icon name="headphones" size="sm" />
                        <span>开始前请取下耳机，让清洁声波直接作用于扬声器。</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            <aside className="control-column" aria-label="清洁控制">
              <section ref={flowCardRef} className="flow-card">
                <div className="flow-card__head">
                  <span className="card-label">本次清洁</span>
                  <span key={modeTitle} className="flow-card__count">{modeTitle}</span>
                </div>
                <ol key={selectedMode ?? 'none'} className="flow-list">
                  {flowSteps.map((step, index) => (
                    <li key={`${selectedMode ?? 'none'}-${step.title}`} className="flow-step">
                      <span className="flow-step__index">{String(index + 1).padStart(2, '0')}</span>
                      <div className="flow-step__text">
                        <strong>{step.title}</strong>
                        <span>{step.detail}</span>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="flow-card__footer">
                  <div key={selectedMode ?? 'none'} className="flow-card__footer-inner">
                    {soundSelected ? (
                      <><Icon name="volume" size="sm" /><span>{waveSummary}</span><span className="flow-card__duration">{durationSeconds}s</span></>
                    ) : keyboardSelected ? (
                      <><Icon name="keyboard" size="sm" /><span>长按退出</span><span className="flow-card__duration">{holdSeconds}s</span></>
                    ) : screenSelected ? (
                      <><Icon name="monitor" size="sm" /><span>任意键 / 点击退出</span></>
                    ) : (
                      <><Icon name="clock" size="sm" /><span>等待选择清洁方式</span></>
                    )}
                  </div>
                </div>
              </section>

              {soundRunning ? (
                <button type="button" className="start-button start-button--stop" onClick={() => { void handleStopSound() }}>
                  <Icon name="close" />
                  <span>{buttonLabel}</span>
                  <span className="start-button__arrow" aria-hidden="true"><Icon name="arrowRight" size="sm" /></span>
                </button>
              ) : (
                <button type="button" className="start-button" disabled={!canStart} onClick={() => { void handleStart() }}>
                  {busy ? <Icon name="spinner" className="spin" /> : <Icon key={keyboardSelected ? 'keyboard' : screenSelected ? 'monitor' : 'wave'} name={keyboardSelected ? 'keyboard' : screenSelected ? 'monitor' : 'wave'} className="start-button__mode-icon" />}
                  <span>{buttonLabel}</span>
                  <span className="start-button__arrow" aria-hidden="true">{!busy && <Icon name="arrowRight" size="sm" />}</span>
                </button>
              )}

              <section ref={exitCardRef} className="exit-card">
                <div key={exitCardMode} className="exit-card__content">
                  {screenSelected && !keyboardSelected && !soundSelected ? (
                    <>
                      <div className="exit-card__head"><span className="card-label">退出方式</span></div>
                      <p className="exit-card__hint">按任意键或点击鼠标</p>
                      <p className="exit-card__sub">即可退出屏幕清洁；键盘不会被锁定。</p>
                    </>
                  ) : keyboardSelected && !soundSelected ? (
                    <>
                      <div className="exit-card__head">
                        <span className="card-label">提前退出</span>
                        <button type="button" className="text-button" disabled={busy} onClick={() => setDialogOpen(true)}>更改</button>
                      </div>
                      <div className="exit-card__keys"><Keycaps tokens={settings.shortcut} platform={boot.platform} size="md" /></div>
                      <p className="exit-card__hint">同时长按 <strong>{holdSeconds} 秒</strong> 即可退出</p>
                      <p className="exit-card__sub">在键盘清洁模式中按住时显示剩余时间。</p>
                    </>
                  ) : soundSelected ? (
                    <>
                      <div className="exit-card__head"><span className="card-label">结束方式</span></div>
                      <p className="exit-card__hint">{durationSeconds} 秒后自动停止</p>
                      <p className="exit-card__sub">也可以点击「停止声音清洁」提前结束；不会锁定键盘或黑屏。</p>
                    </>
                  ) : (
                    <>
                      <div className="exit-card__head"><span className="card-label">退出方式</span></div>
                      <p className="exit-card__sub">请先选择清洁方式。</p>
                    </>
                  )}
                </div>
              </section>
            </aside>
          </div>
        </div>
        )}
      </main>

      <SettingsDialog
        open={dialogOpen}
        platform={boot.platform}
        shortcut={settings.shortcut}
        holdMs={boot.holdMs}
        durationMs={boot.durationMs}
        onClose={() => setDialogOpen(false)}
        onSave={saveShortcut}
      />

      <AudioDialog
        open={audioDialogOpen}
        status={audioStatus}
        busy={audioBusy}
        error={audioError}
        onClose={closeAudioDialog}
        onConfirm={() => { void handleEnableAudio() }}
      />

      {toast && (
        <div className={`toast toast--${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'}>
          <span className="toast__icon"><Icon name={toast.kind === 'error' ? 'warning' : 'check'} size="sm" /></span>
          <span className="toast__message">{toast.message}</span>
          <button type="button" className="toast__close" aria-label="关闭提示" onClick={() => setToast(null)}><Icon name="close" size="sm" /></button>
        </div>
      )}
    </div>
  )
}

function AnimatedBanner({ banner }: { banner: BannerSpec | null }) {
  const [rendered, setRendered] = useState<BannerSpec | null>(banner)
  const [open, setOpen] = useState(false)
  const latestRef = useRef<BannerSpec | null>(banner)
  latestRef.current = banner
  const bannerKey = banner?.key ?? null
  useEffect(() => {
    let timer: number | null = null
    let frame = 0
    if (bannerKey != null) {
      setRendered(latestRef.current)
      frame = requestAnimationFrame(() => { setOpen(true) })
    } else {
      setOpen(false)
      timer = window.setTimeout(() => { setRendered(null) }, 420)
    }
    return () => {
      if (frame) cancelAnimationFrame(frame)
      if (timer != null) window.clearTimeout(timer)
    }
  }, [bannerKey])
  const visibleBanner = banner ?? rendered
  const expanded = bannerKey != null && open
  if (!visibleBanner) return null
  return (
    <div className={'banner-collapse' + (expanded ? ' is-open' : '')} aria-hidden={!expanded} inert={!expanded}>
      <div className="banner-collapse__inner">
        <div className="banner-collapse__content">
          <section
            key={visibleBanner.key}
            className={'shield-banner shield-banner--' + visibleBanner.tone}
            role={visibleBanner.role}
            data-sound-running={visibleBanner.key === 'sound-running' ? 'true' : undefined}
          >
            <span className="shield-banner__icon"><Icon name={visibleBanner.icon} /></span>
            <div className="shield-banner__copy">
              <strong>{visibleBanner.title}</strong>
              <span>{visibleBanner.body}</span>
            </div>
            {visibleBanner.action && (
              <button type="button" className="banner-action" disabled={visibleBanner.action.disabled} onClick={visibleBanner.action.onClick}>
                {visibleBanner.action.label}
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}