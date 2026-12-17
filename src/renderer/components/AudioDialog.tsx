import { useEffect, useRef } from 'react'
import type { AudioStatus } from '../../shared/protocol'
import { Icon } from './Icon'

interface AudioDialogProps {
  open: boolean
  status: AudioStatus
  busy: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}

export function AudioDialog({ open, status, busy, error, onClose, onConfirm }: AudioDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="audio-dialog"
      aria-labelledby="audio-dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClose={() => { if (open) onClose() }}
      onClick={(event) => {
        if (event.target === dialogRef.current && !busy) onClose()
      }}
    >
      <div className="audio-card">
        <span className="audio-card__icon" aria-hidden="true">
          <Icon name={status.available ? 'volume' : 'warning'} size="lg" />
        </span>
        <div className="audio-card__heading">
          <p className="eyebrow">扬声器状态</p>
          <h2 id="audio-dialog-title">{status.available ? '扬声器正处于静音状态' : '未检测到可用的扬声器'}</h2>
        </div>
        <p className="audio-card__text">
          {status.available
            ? '要开启扬声器并做一次静默检测吗？检测只读取输出设备状态，不会播放任何音频。'
            : '请先连接或启用系统输出设备，然后重新检测。'}
        </p>
        {status.deviceName && (
          <div className="audio-device">
            <span>当前输出</span>
            <strong>{status.deviceName}</strong>
          </div>
        )}
        {error && (
          <p className="audio-error" role="alert">
            <Icon name="warning" size="sm" />
            <span>{error}</span>
          </p>
        )}
        <div className="audio-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>
            {status.available ? '暂不开启' : '知道了'}
          </button>
          {status.available && (
            <button type="button" className="primary-dialog-button" disabled={busy} onClick={onConfirm}>
              {busy ? (
                <>
                  <Icon name="spinner" size="sm" className="spin" />
                  <span>正在检测…</span>
                </>
              ) : (
                <span>开启并检测</span>
              )}
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}
