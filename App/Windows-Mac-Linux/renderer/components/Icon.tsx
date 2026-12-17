import type { SVGProps } from 'react'

export type IconName =
  | 'wave'
  | 'keyboard'
  | 'clock'
  | 'arrowRight'
  | 'shield'
  | 'check'
  | 'close'
  | 'minimize'
  | 'warning'
  | 'headphones'
  | 'volume'
  | 'lock'
  | 'monitor'
  | 'spinner'

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName
  size?: 'sm' | 'md' | 'lg'
}

export function Icon({ name, size = 'md', className, ...props }: IconProps) {
  const classes = ['icon', `icon--${size}`, className].filter(Boolean).join(' ')
  return (
    <svg className={classes} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      {name === 'wave' && (
        <>
          <path d="M3.5 10v4" />
          <path d="M7.5 7.5v9" />
          <path d="M11.5 4.5v15" />
          <path d="M15.5 8v8" />
          <path d="M19.5 10v4" />
        </>
      )}
      {name === 'keyboard' && (
        <>
          <rect x="3" y="6" width="18" height="12" rx="3" />
          <path d="M7 10h.01M11 10h.01M15 10h.01M18 10h.01M8 14h8" />
        </>
      )}
      {name === 'clock' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </>
      )}
      {name === 'arrowRight' && (
        <>
          <path d="M5 12h13" />
          <path d="m13 7 5 5-5 5" />
        </>
      )}
      {name === 'shield' && (
        <>
          <path d="M12 3.5 19 6v5.4c0 4.2-2.7 7.4-7 9.1-4.3-1.7-7-4.9-7-9.1V6l7-2.5Z" />
          <path d="m9 12 2 2 4-4" />
        </>
      )}
      {name === 'check' && <path d="m5 12.5 4.2 4.2L19 7" />}
      {name === 'close' && <path d="M6 6l12 12M18 6 6 18" />}
      {name === 'minimize' && <path d="M5 12h14" />}
      {name === 'warning' && (
        <>
          <path d="m12 3.8 9 15.7H3l9-15.7Z" />
          <path d="M12 9.5v4.3" />
          <path d="M12 16.7h.01" />
        </>
      )}
      {name === 'headphones' && (
        <>
          <path d="M4.5 13v-1a7.5 7.5 0 0 1 15 0v1" />
          <rect x="3.5" y="12.5" width="4" height="7" rx="2" />
          <rect x="16.5" y="12.5" width="4" height="7" rx="2" />
        </>
      )}
      {name === 'volume' && (
        <>
          <path d="M4 9.5h3L11 6v12l-4-3.5H4Z" />
          <path d="M15 9.5c1.2 1.4 1.2 3.6 0 5M17.8 7c2.4 2.8 2.4 7.2 0 10" />
        </>
      )}
      {name === 'lock' && (
        <>
          <rect x="5" y="10.5" width="14" height="10" rx="3" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
          <path d="M12 14.5v2" />
        </>
      )}
      {name === 'monitor' && (
        <>
          <rect x="3.5" y="4.5" width="17" height="11.5" rx="2.5" />
          <path d="M9 20h6M12 16v4" />
        </>
      )}
      {name === 'spinner' && <path d="M20 12a8 8 0 1 1-2.3-5.6" />}
    </svg>
  )
}
