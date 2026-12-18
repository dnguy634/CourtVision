import Link from 'next/link'
import type { ReactNode } from 'react'
import { UserMenu } from './user-menu'

type Page = 'predictions' | 'accuracy' | 'watchlist'

// Shared header for every page: logo, nav links and the sign-in menu.
// `children` adds page-specific nav items (the home page passes "How it works").
export default function SiteHeader({ active, children }: { active?: Page; children?: ReactNode }) {
  const link = (page: Page, href: string, label: string) =>
    active === page ? (
      <span className="text-white">{label}</span>
    ) : (
      <Link href={href} className="hover:text-white">{label}</Link>
    )

  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <Link href="/" className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-flame">
          <BallIcon />
        </div>
        <span className="font-display text-xl font-extrabold">CourtVision</span>
      </Link>
      <div className="flex flex-wrap items-center gap-6">
        <nav className="flex flex-wrap gap-6 text-sm font-medium text-muted">
          {link('predictions', '/', 'Predictions')}
          {link('accuracy', '/accuracy', 'Accuracy')}
          {link('watchlist', '/watchlist', 'Watchlist')}
          {children}
          <a href="https://github.com/dnguy634/CourtVision" className="hover:text-white">GitHub</a>
        </nav>
        <UserMenu />
      </div>
    </header>
  )
}

function BallIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <circle cx="11" cy="11" r="9" fill="none" stroke="#160B33" strokeWidth="1.8" />
      <path
        d="M2 11h18M11 2v18M4.5 4.5c3.5 3.5 3.5 9.5 0 13M17.5 4.5c-3.5 3.5-3.5 9.5 0 13"
        fill="none" stroke="#160B33" strokeWidth="1.5"
      />
    </svg>
  )
}
