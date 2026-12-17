export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={['brand-mark', className].filter(Boolean).join(' ')} viewBox="0 0 40 40" role="img" aria-label="ByteBreeze">
      <rect width="40" height="40" rx="12" className="brand-mark__tile" />
      <path d="M8.5 15.5c4.1-5.1 8.3-5.1 12 0s7.9 5.1 11.5 0" className="brand-mark__stroke brand-mark__stroke--strong" />
      <path d="M8.5 22c4.1-5.1 8.3-5.1 12 0s7.9 5.1 11.5 0" className="brand-mark__stroke" />
      <path d="M9.5 28.5h9" className="brand-mark__stroke brand-mark__stroke--soft" />
      <circle cx="29.5" cy="28.5" r="2.3" className="brand-mark__dot" />
    </svg>
  )
}
