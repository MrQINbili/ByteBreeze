import { useCallback, useEffect, useRef, useState } from 'react'
import type { AudioStatus, BootstrapState, SessionPhase, ShieldStatus } from '../shared/protocol'
import { DEFAULT_SETTINGS, HOLD_DURATION_MS, CLEANING_DURATION_MS } from '../shared/constants'
import type { Settings, SpeakerCount } from '../shared/shortcut'
import { PLATFORM_LABEL, SPEAKER_OPTIONS } from '../shared/speakers'
import { shortcutText } from '../shared/tokens'
import { BrandMark } from './components/BrandMark'
import { AudioDialog } from './components/AudioDialog'
import { Icon } from './components/Icon'
import { Keycaps } from './components/Keycaps'
import { SettingsDialog } from './components/SettingsDialog'
import { SpeakerIllustration } from './components/SpeakerIllustration'
import { CleaningAudioEngine } from './audio/cleaning-audio'

type AudioState = 'idle' | 'ready' | 'playing' | 'stopping' | 'stopped' | 'error'
type ToastState = { kind: 'success' | 'error'; message: string }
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
  const audioRef = useRef<AudioController | null>(null)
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
      if (state.phase === 'idle') setStarting(false)
    })
    const offResult = window.bytebreeze.onSessionResult((result) => {
      if (!active) return
      setStarting(false)
      setPhase('idle')
      showToast(result.kind === 'error' ? 'error' : 'success', result.message)
    })
    void window.bytebreeze.getBootstrap().then((state) => {
      if (!active) return
      setBoot(state)
      setSettings(state.settings)
      setShield(state.shield)
      setPhase(state.session.phase)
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
    if (phase === 'active' && previous !== 'active') {
      setAudioState('playing')
      void engine.play(settingsRef.current.speakerCount).catch(() => {
        setAudioState('error')
        window.bytebreeze.notifyAudioStopped()
      })
    } else if (previous === 'active' && phase !== 'active') {
      setAudioState('stopping')
      void engine.stop().then(() => {
        setAudioState('stopped')
        window.bytebreeze.notifyAudioStopped()
      })
    }
  }, [phase])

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
    if (!shield.available) {
      showToast('error', shield.needsPermission ? '请先开启辅助功能权限。' : shield.message ?? '当前环境无法开始清洁。')
      return
    }
    if (settings.speakerCount === 3 && !threeConfirmed) {
      showToast('error', '三扬声器音量更高，请先勾选确认后再开始。')
      return
    }
    setStarting(true)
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
    try {
      const result = await window.bytebreeze.startSession()
      if (!result.ok) {
        setStarting(false)
        audioRef.current?.stopImmediately()
        setAudioState('idle')
        showToast('error', result.message ?? '无法开始清洁，请重试。')
        void refreshShield()
      }
    } catch {
      setStarting(false)
      audioRef.current?.stopImmediately()
      setAudioState('idle')
      showToast('error', '无法开始清洁，请检查权限或重新打开应用。')
      void refreshShield()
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

  const busy = starting || phase !== 'idle'
  const threeLocked = settings.speakerCount === 3 && !threeConfirmed
  const audioReady = audioStatus.supported === false || (audioStatus.available && !audioStatus.muted)
  const canStart = !busy && shield.available && audioReady && !threeLocked
  const holdSeconds = Math.round(boot.holdMs / 1000)
  const durationSeconds = Math.round(boot.durationMs / 1000)
  const activeOption = SPEAKER_OPTIONS.find((option) => option.count === settings.speakerCount) ?? SPEAKER_OPTIONS[1]
  const buttonLabel = busy ? (phase === 'preparing' ? '正在准备…' : '清洁进行中') : '开始清洁'
  const statusClass = shield.available ? 'is-ready' : shield.needsPermission ? 'is-waiting' : 'is-blocked'
  const statusTitle = shield.available ? '准备就绪' : shield.needsPermission ? '等待授权' : '环境受限'
  const waveSummary = settings.speakerCount === 1 ? '单路柔和声波' : settings.speakerCount === 2 ? '双路交替声波' : '三路叠加声波'
  const flowSteps = [
    { title: '锁定设备', detail: '键盘屏蔽，屏幕关闭' },
    { title: '播放清洁声波', detail: `低频脉冲持续 ${durationSeconds} 秒` },
    { title: '自动恢复', detail: '声音停止，键盘与屏幕恢复' }
  ]

  return (
    <div className={`app-shell platform-${boot.platform}`} data-session-phase={phase} data-audio-state={audioState}>
      <aside className="sidebar">
        <div className="sidebar__drag" aria-hidden="true" />
        <div className="brand">
          <BrandMark />
          <div className="brand__text">
            <span className="brand__name">ByteBreeze</span>
            <span className="brand__sub">扬声器护理</span>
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
            <span className="sidebar__status-title">{statusTitle}</span>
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
        <div className="main-inner">
          <header className="hero">
            <div className="hero__copy">
              <p className="eyebrow">扬声器护理</p>
              <h1 className="hero__title">让声音，重新清透。</h1>
              <p className="hero__subtitle">一段会自动停止的低频清洁声波，给扬声器一次温和护理。</p>
            </div>
            <div className="hero__badge">
              <Icon name="clock" size="sm" />
              <span>{durationSeconds} 秒自动停止</span>
            </div>
          </header>

          {!shield.available && (
            <section className={`shield-banner${shield.needsPermission ? ' shield-banner--permission' : ' shield-banner--blocked'}`} role="alert">
              <span className="shield-banner__icon"><Icon name={shield.needsPermission ? 'shield' : 'warning'} /></span>
              <div className="shield-banner__copy">
                <strong>{shield.needsPermission ? '开启辅助功能权限' : '当前环境无法锁定键盘'}</strong>
                <span>{shield.needsPermission ? '在系统设置中开启 ByteBreezeShield 的辅助功能权限，返回后会自动检查。' : shield.message ?? '请重新打开 ByteBreeze。'}</span>
              </div>
              {shield.needsPermission && (
                <button type="button" className="banner-action" disabled={shieldBusy} onClick={() => { void handleShieldRequest() }}>
                  {shieldBusy ? '正在打开…' : '去开启'}
                </button>
              )}
            </section>
          )}

          {!audioReady && !audioDialogOpen && (
            <section className="shield-banner shield-banner--permission" role="status">
              <span className="shield-banner__icon"><Icon name={audioStatus.available ? 'volume' : 'warning'} /></span>
              <div className="shield-banner__copy">
                <strong>{audioStatus.available ? '扬声器处于静音状态' : '未检测到可用的扬声器'}</strong>
                <span>{audioStatus.available ? '开启后会先进行无声检测，不会播放任何声音。' : audioStatus.message ?? '请连接或启用系统输出设备后重新检测。'}</span>
              </div>
              <button
                type="button"
                className="banner-action"
                onClick={() => {
                  if (audioStatus.available) {
                    setAudioError(null)
                    setAudioDialogOpen(true)
                  } else {
                    void refreshAudio()
                  }
                }}
              >
                {audioStatus.available ? '开启并检测' : '重新检测'}
              </button>
            </section>
          )}

          <div className="workspace">
            <section className="selection-panel" aria-labelledby="speaker-heading">
              <div className="section-head">
                <div>
                  <h2 id="speaker-heading">选择扬声器数量</h2>
                  <p>清洁时会关闭屏幕，并暂时屏蔽键盘输入。</p>
                </div>
              </div>

              <div className="speaker-grid" role="group" aria-label="扬声器数量">
                {SPEAKER_OPTIONS.map((option) => {
                  const selected = settings.speakerCount === option.count
                  return (
                    <button
                      key={option.count}
                      type="button"
                      className={`speaker-option${selected ? ' is-selected' : ''}${option.caution ? ' speaker-option--caution' : ''}`}
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => { void selectSpeaker(option.count) }}
                    >
                      <span className="speaker-option__top">
                        <span className="speaker-option__art"><SpeakerIllustration count={option.count} /></span>
                        {option.badge && <span className={`option-badge${option.caution ? ' option-badge--caution' : ''}`}>{option.badge}</span>}
                      </span>
                      <span className="speaker-option__title">{option.title}</span>
                      <span className="speaker-option__tagline">{option.tagline}</span>
                      <span className="speaker-option__desc">{option.description}</span>
                      <span className="speaker-option__check" aria-hidden="true"><Icon name="check" size="sm" /></span>
                    </button>
                  )
                })}
              </div>

              <div className={`selection-notice${settings.speakerCount === 3 ? ' is-warning' : ''}`} aria-live="polite">
                {settings.speakerCount === 3 ? (
                  <div className="warning-box">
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
                  <div className="quiet-tip">
                    <Icon name="headphones" size="sm" />
                    <span>开始前请取下耳机，让清洁声波直接作用于扬声器。</span>
                  </div>
                )}
              </div>
            </section>

            <aside className="control-column" aria-label="清洁控制">
              <section className="flow-card">
                <div className="flow-card__head">
                  <span className="card-label">本次清洁</span>
                  <span className="flow-card__count">{activeOption.title}</span>
                </div>
                <ol className="flow-list">
                  {flowSteps.map((step, index) => (
                    <li key={step.title} className="flow-step">
                      <span className="flow-step__index">{String(index + 1).padStart(2, '0')}</span>
                      <div className="flow-step__text">
                        <strong>{step.title}</strong>
                        <span>{step.detail}</span>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="flow-card__footer">
                  <Icon name="volume" size="sm" />
                  <span>{waveSummary}</span>
                  <span className="flow-card__duration">{durationSeconds}s</span>
                </div>
              </section>

              <button type="button" className="start-button" disabled={!canStart} onClick={() => { void handleStart() }}>
                {busy ? <Icon name="spinner" className="spin" /> : <Icon name="wave" />}
                <span>{buttonLabel}</span>
                <span className="start-button__arrow" aria-hidden="true">{!busy && <Icon name="arrowRight" size="sm" />}</span>
              </button>

              <section className="exit-card">
                <div className="exit-card__head">
                  <span className="card-label">提前退出</span>
                  <button type="button" className="text-button" disabled={busy} onClick={() => setDialogOpen(true)}>更改</button>
                </div>
                <div className="exit-card__keys">
                  <Keycaps tokens={settings.shortcut} platform={boot.platform} size="md" />
                </div>
                <p className="exit-card__hint">同时长按 <strong>{holdSeconds} 秒</strong> 即可退出</p>
                <p className="exit-card__sub">按住时屏幕会亮起，并显示剩余时间。</p>
              </section>
            </aside>
          </div>
        </div>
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
