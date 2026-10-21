import type { ReactNode } from 'react'

type BrainZenIconName =
  | 'database'
  | 'link'
  | 'bell'
  | 'users'
  | 'search'
  | 'chevron-down'
  | 'sort'
  | 'plus'

type BrainZenIconProps = {
  name: BrainZenIconName
  size?: number
  className?: string
}

const drawings: Record<BrainZenIconName, ReactNode> = {
  database: (
    <>
      <ellipse cx="12" cy="5" rx="8" ry="3" />
      <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" />
      <path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
      <path d="M4 18c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </>
  ),
  link: (
    <>
      <path d="M10 13.5 8.5 15a4 4 0 0 1-5.7-5.7l4-4a4 4 0 0 1 5.7 0" />
      <path d="m14 10.5 1.5-1.5a4 4 0 0 1 5.7 5.7l-4 4a4 4 0 0 1-5.7 0" />
      <path d="m8.5 15 7-7" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21v-2a7 7 0 0 1 14 0v2" />
      <path d="M16 4.5a4 4 0 0 1 0 7.5" />
      <path d="M18 14a6 6 0 0 1 4 5.7V21" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 5 5" />
    </>
  ),
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  sort: (
    <>
      <path d="M7 3v18" />
      <path d="m3 7 4-4 4 4" />
      <path d="M17 21V3" />
      <path d="m13 17 4 4 4-4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
}

export default function BrainZenIcon({
  name,
  size = 20,
  className,
}: BrainZenIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {drawings[name]}
    </svg>
  )
}
