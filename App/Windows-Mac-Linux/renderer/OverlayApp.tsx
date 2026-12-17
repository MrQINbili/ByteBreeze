import { Fragment, useEffect, useState } from 'react'
import { HOLD_DURATION_MS } from '../shared/constants'
import type { OverlayPayload, OverlayProgress } from '../shared/protocol'
import { shortcutLabel } from '../shared/tokens'

const RING_RADIUS = 88
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
const EMPTY_PROGRESS: OverlayProgress = { pressed: [], remainingMs: HOLD_DURATION_MS, holdMs: HOLD_DURATION_MS }

export function OverlayApp() {
  const [payload, setPayload] = useState<OverlayPayload | null>(null)
  const [progress, setProgress] = useState<OverlayProgress>(EMPTY_PROGRESS)

  useEffect(() => {
    window.bytebreeze.overlayReady()
    const offState = window.bytebreeze.onOverlayState((state) => {
      setPayload(state)
      setProgress({ pressed: [], remainingMs: state.holdMs, holdMs: state.holdMs })
    })
    const offProgress = window.bytebreeze.onOverlayProgress((next) => setProgress(next))
    const offFinish = window.bytebreeze.onOverlayFinish(() => setPayload(null))
    return () => {
      offState()
      offProgress()
      offFinish()
    }
  }, [])

  useEffect(() => {
    if (!payload || payload.mode !== 'screen') return
    const dismiss = () => window.bytebreeze.dismissOverlay()
    window.addEventListener('keydown', dismiss)
    window.addEventListener('mousedown', dismiss)
    return () => {
      window.removeEventListener('keydown', dismiss)
      window.removeEventListener('mousedown', dismiss)
    }
  }, [payload])

  if (!payload) return <div className="overlay-root" aria-hidden="true" />

  if (payload.mode === 'screen') {
    return (
      <div className="overlay-root overlay-root--active overlay-root--screen is-visible" data-mode="screen" data-visible="true">
        <div className="overlay-stage">
          <span className="overlay-screen-hint">按任意键或点击鼠标退出屏幕清洁</span>
        </div>
      </div>
    )
  }

  const fullHeld = payload.shortcut.every((token) => progress.pressed.includes(token))
  const active = fullHeld
  const holdMs = Math.max(1, payload.holdMs)
  const remainingMs = fullHeld ? Math.max(0, Math.min(holdMs, progress.remainingMs)) : holdMs
  const remainingText = (remainingMs / 1000).toFixed(1)
  const progressFraction = fullHeld ? Math.max(0, Math.min(1, 1 - remainingMs / holdMs)) : 0
  const dashOffset = RING_CIRCUMFERENCE * (1 - progressFraction)
  const seconds = holdMs / 1000
  const holdLabel = Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1)

  return (
    <div
      className={`overlay-root overlay-root--active${active ? ' is-visible' : ''}`}
      data-mode={payload.mode}
      data-visible={active ? 'true' : 'false'}
      data-full-held={fullHeld ? 'true' : 'false'}
      data-state={active ? 'counting' : 'hint'}
      data-remaining={remainingText}
    >
      <div className="overlay-stage">
        <div className="overlay-hint" aria-hidden={active}>
          <span>长按</span>
          {payload.shortcut.map((token, index) => (
            <Fragment key={token}>
              {index > 0 && <span className="overlay-hint__plus" aria-hidden="true">+</span>}
              <span className="overlay-hint__key">{shortcutLabel(token, payload.platform)}</span>
            </Fragment>
          ))}
          <span>{holdLabel} 秒即可退出清洁</span>
        </div>

        <div className="overlay-detail" aria-hidden={!active}>
          <div className="hold-visual">
            <svg className="hold-ring" viewBox="0 0 220 220" aria-hidden="true">
              <circle className="hold-ring__track" cx="110" cy="110" r={RING_RADIUS} />
              <circle
                className="hold-ring__value"
                cx="110"
                cy="110"
                r={RING_RADIUS}
                style={{ strokeDasharray: RING_CIRCUMFERENCE, strokeDashoffset: dashOffset }}
              />
            </svg>
            <div className="hold-readout">
              <span className="hold-readout__number">{remainingText}</span>
              <span className="hold-readout__unit">秒</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
