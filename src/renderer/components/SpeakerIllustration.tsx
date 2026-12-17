import type { SpeakerCount } from '../../shared/shortcut'

const cabinet = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinejoin: 'round' } as const
const wave = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' } as const

export function SpeakerIllustration({ count }: { count: SpeakerCount }) {
  return (
    <svg className="speaker-illustration" viewBox="0 0 160 96" aria-hidden="true" focusable="false">
      {count === 1 && (
        <g>
          <rect x="56" y="17" width="48" height="64" rx="15" {...cabinet} />
          <circle cx="80" cy="40" r="12" {...cabinet} />
          <circle cx="80" cy="40" r="3" className="speaker-illustration__fill" />
          <circle cx="80" cy="65" r="5.5" {...cabinet} />
          <path d="M116 32c4.5 7 4.5 18 0 25M125 25c8.2 11.4 8.2 28.6 0 40" {...wave} className="speaker-illustration__wave" />
          <path d="M44 36c-3 5-3 12 0 17" {...wave} className="speaker-illustration__wave-soft" />
        </g>
      )}
      {count === 2 && (
        <g>
          <rect x="23" y="21" width="47" height="58" rx="14" {...cabinet} />
          <circle cx="46.5" cy="42" r="11" {...cabinet} />
          <circle cx="46.5" cy="42" r="2.8" className="speaker-illustration__fill" />
          <circle cx="46.5" cy="64" r="5" {...cabinet} />
          <rect x="90" y="21" width="47" height="58" rx="14" {...cabinet} />
          <circle cx="113.5" cy="42" r="11" {...cabinet} />
          <circle cx="113.5" cy="42" r="2.8" className="speaker-illustration__fill" />
          <circle cx="113.5" cy="64" r="5" {...cabinet} />
          <path d="M74 39c3.5 5 3.5 11 0 16M86 39c-3.5 5-3.5 11 0 16" {...wave} className="speaker-illustration__wave" />
          <path d="M10 38c-2.5 5-2.5 11 0 16M150 38c2.5 5 2.5 11 0 16" {...wave} className="speaker-illustration__wave-soft" />
        </g>
      )}
      {count === 3 && (
        <g>
          <rect x="9" y="25" width="38" height="52" rx="12" {...cabinet} />
          <circle cx="28" cy="44" r="9" {...cabinet} />
          <circle cx="28" cy="44" r="2.4" className="speaker-illustration__fill" />
          <circle cx="28" cy="63" r="4.2" {...cabinet} />
          <rect x="61" y="15" width="38" height="66" rx="12" {...cabinet} />
          <circle cx="80" cy="37" r="11" {...cabinet} />
          <circle cx="80" cy="37" r="3.2" className="speaker-illustration__accent" />
          <circle cx="80" cy="63" r="5" {...cabinet} />
          <rect x="113" y="25" width="38" height="52" rx="12" {...cabinet} />
          <circle cx="132" cy="44" r="9" {...cabinet} />
          <circle cx="132" cy="44" r="2.4" className="speaker-illustration__fill" />
          <circle cx="132" cy="63" r="4.2" {...cabinet} />
          <path d="M51 40c3.2 5 3.2 11 0 16M57 40c-3.2 5-3.2 11 0 16M103 40c3.2 5 3.2 11 0 16M109 40c-3.2 5-3.2 11 0 16" {...wave} className="speaker-illustration__wave" />
        </g>
      )}
    </svg>
  )
}
