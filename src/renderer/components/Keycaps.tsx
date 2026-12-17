import { Fragment } from 'react'
import type { PlatformName } from '../../shared/shortcut'
import { shortcutLabel, shortcutText } from '../../shared/tokens'

interface KeycapsProps {
  tokens: string[]
  platform: PlatformName
  size?: 'sm' | 'md' | 'lg'
  held?: string[]
}

export function Keycaps({ tokens, platform, size = 'md', held }: KeycapsProps) {
  return (
    <span className={`keycaps keycaps--${size}`} aria-label={shortcutText(tokens, platform)}>
      {tokens.map((token, index) => (
        <Fragment key={token}>
          {index > 0 && <span className="keycap-plus" aria-hidden="true">+</span>}
          <kbd className={`keycap${held?.includes(token) ? ' is-held' : ''}`}>{shortcutLabel(token, platform)}</kbd>
        </Fragment>
      ))}
    </span>
  )
}
