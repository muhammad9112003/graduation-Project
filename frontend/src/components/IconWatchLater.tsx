type IconProps = {
  size?: number
  filled?: boolean
}

export function IconWatchLater({ size = 20, filled = false }: IconProps) {
  if (filled) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 2a10 10 0 1010 10A10 10 0 0012 2zm.75 5.25a.75.75 0 00-1.5 0v4.69l-2.22 2.22a.75.75 0 101.06 1.06l2.72-2.72V7.25z" />
      </svg>
    )
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
