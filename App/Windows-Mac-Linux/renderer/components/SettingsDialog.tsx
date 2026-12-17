import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { PlatformName } from '../../shared/shortcut'
import { DEFAULT_SHORTCUT } from '../../shared/constants'
import { isAllowedShortcutToken } from '../../shared/shortcut'
import { shortcutLabel } from '../../shared/tokens'
import { Icon } from './Icon'
import { Keycaps } from './Keycaps'

interface SettingsDialogProps {
  open: boolean
  platform: PlatformName
  shortcut: string[]
  holdMs: number
  durationMs: number
  onClose: () => void
  onSave: (shortcut: string[]) => Promise<{ ok: boolean; message?: string }>
}

export function SettingsDialog({ open, platform, shortcut, holdMs, durationMs, onClose, onSave }: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [recording, setRecording] = useState(false)
  const [held, setHeld] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const heldRef = useRef<string[]>([])
  const chosenRef = useRef<string[]>([])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setRecording(false)
      setHeld([])
      setError(null)
      setSaved(false)
      setSaving(false)
      heldRef.current = []
      chosenRef.current = []
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    if (!saved) return
    const timer = window.setTimeout(() => setSaved(false), 1800)
    return () => window.clearTimeout(timer)
  }, [saved])

  const cancelRecording = () => {
    heldRef.current = []
    chosenRef.current = []
    setHeld([])
    setRecording(false)
  }

  const finishSelection = async (keys: string[]) => {
    setSaving(true)
    setError(null)
    const result = await onSave(keys)
    setSaving(false)
    if (!result.ok) {
      setError(result.message ?? '快捷键保存失败')
      return
    }
    setSaved(true)
  }

  const startRecording = () => {
    heldRef.current = []
    chosenRef.current = []
    setHeld([])
    setError(null)
    setSaved(false)
    setRecording(true)
  }

  const handleRecordKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return
    event.preventDefault()
    event.stopPropagation()
    if (event.repeat) return
    if (event.code === 'Escape') {
      cancelRecording()
      return
    }
    if (!isAllowedShortcutToken(event.code)) {
      setError('这个按键暂不支持，请换一个组合')
      return
    }
    if (heldRef.current.includes(event.code)) return
    if (!chosenRef.current.includes(event.code) && chosenRef.current.length >= 3) {
      setError('最多同时使用 3 个按键')
      return
    }
    const nextHeld = [...heldRef.current, event.code]
    heldRef.current = nextHeld
    setHeld(nextHeld)
    if (!chosenRef.current.includes(event.code)) chosenRef.current = [...chosenRef.current, event.code]
    setError(null)
  }

  const handleRecordKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return
    event.preventDefault()
    event.stopPropagation()
    if (!heldRef.current.includes(event.code)) return
    const nextHeld = heldRef.current.filter((token) => token !== event.code)
    heldRef.current = nextHeld
    setHeld(nextHeld)
    if (nextHeld.length === 0 && chosenRef.current.length > 0) {
      const chosen = [...chosenRef.current]
      chosenRef.current = []
      setRecording(false)
      void finishSelection(chosen)
    }
  }

  const handleReset = async () => {
    cancelRecording()
    setError(null)
    setSaved(false)
    await finishSelection([...DEFAULT_SHORTCUT])
  }

  const isDefault = shortcut.length === DEFAULT_SHORTCUT.length && shortcut.every((token, index) => token === DEFAULT_SHORTCUT[index])
  const holdSeconds = Math.round(holdMs / 1000)
  const durationSeconds = Math.round(durationMs / 1000)

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby="settings-title"
      onCancel={(event) => {
        event.preventDefault()
        if (recording) cancelRecording()
        else onClose()
      }}
      onClose={() => { if (open) onClose() }}
      onClick={(event) => {
        if (event.target !== dialogRef.current) return
        if (recording) cancelRecording()
        else onClose()
      }}
    >
      <div className="settings-card">
        <header className="settings-header">
          <div>
            <p className="eyebrow">快捷键</p>
            <h2 id="settings-title">退出清洁的组合键</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="关闭快捷键设置"
            onClick={() => {
              cancelRecording()
              onClose()
            }}
          >
            <Icon name="close" />
          </button>
        </header>

        <p className="settings-intro">键盘清洁或键盘 + 屏幕清洁时，同时按住这组按键并保持 {holdSeconds} 秒即可退出。</p>

        <section className="shortcut-current" aria-label="当前快捷键">
          <span className="field-label">当前组合</span>
          <div className="shortcut-current__keys">
            <Keycaps tokens={shortcut} platform={platform} size="lg" />
          </div>
        </section>

        <section className="shortcut-editor" aria-label="录入新快捷键">
          <div className="shortcut-editor__head">
            <span className="field-label">新的组合</span>
            {saved && <span className="settings-saved" role="status"><Icon name="check" size="sm" />已保存</span>}
          </div>
          <button
            type="button"
            className={`record-button${recording ? ' is-recording' : ''}`}
            aria-pressed={recording}
            aria-label={recording ? '正在录入快捷键，按 Esc 取消' : '录入新快捷键'}
            disabled={saving}
            onClick={() => { if (recording) cancelRecording(); else startRecording() }}
            onKeyDown={handleRecordKeyDown}
            onKeyUp={handleRecordKeyUp}
            onBlur={() => { if (recording) cancelRecording() }}
          >
            {recording ? (
              <>
                <span className="record-dot" aria-hidden="true" />
                {held.length > 0 ? (
                  <span className="record-held">
                    {held.map((token, index) => (
                      <span key={token} className="record-held__item">
                        {index > 0 && <span className="keycap-plus" aria-hidden="true">+</span>}
                        <kbd className="keycap is-held">{shortcutLabel(token, platform)}</kbd>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="record-prompt">请按下新的组合键…</span>
                )}
              </>
            ) : (
              <>
                <Icon name="keyboard" />
                <span>点击录入新快捷键</span>
              </>
            )}
          </button>
          <p className="settings-hint">
            {recording ? '全部松开后自动保存，按 Esc 取消。' : '支持同时按下 1–3 个按键。'}
          </p>
          {error && <p className="settings-error" role="alert"><Icon name="warning" size="sm" />{error}</p>}
        </section>

        <footer className="settings-footer">
          <dl className="settings-meta">
            <div>
              <dt>长按时间</dt>
              <dd>{holdSeconds} 秒</dd>
            </div>
            <div>
              <dt>声音清洁时长</dt>
              <dd>{durationSeconds} 秒自动停止</dd>
            </div>
          </dl>
          <button type="button" className="text-button" disabled={isDefault || saving} onClick={() => { void handleReset() }}>
            恢复默认
          </button>
        </footer>
      </div>
    </dialog>
  )
}
