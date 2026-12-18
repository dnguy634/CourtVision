'use client'

import Link from 'next/link'
import { useState } from 'react'
import { signIn, signOut, useSession } from '@/lib/auth-client'

type Provider = 'github' | 'google'

// Top-right sign-in control. Runs in the browser and asks /api/auth/get-session
// who is signed in, so server-rendered pages stay cacheable.
export function UserMenu() {
  const { data, isPending } = useSession()
  const [busy, setBusy] = useState<Provider | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Avoid a "Sign in" flash for people who are already signed in
  if (isPending) return <div className="h-9 w-24" aria-hidden />

  if (!data) {
    const start = async (provider: Provider) => {
      setBusy(provider)
      setError(null)
      // On success the browser leaves for GitHub/Google and comes back to this page.
      // On failure Better Auth returns an error instead of throwing, so show it.
      const { error } = await signIn.social({ provider, callbackURL: window.location.pathname })
      if (error) {
        console.error('Sign-in failed:', error)
        setError(error.message ?? 'Sign-in failed. Try again.')
        setBusy(null)
      }
    }

    return (
      <details className="relative">
        <summary className="cursor-pointer list-none rounded-full bg-white/10 px-4 py-2 text-sm font-semibold backdrop-blur hover:bg-white/20">
          Sign in
        </summary>
        <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-white/10 bg-zinc-900 p-3 text-sm shadow-xl">
          <button
            onClick={() => start('github')}
            disabled={busy !== null}
            className="w-full rounded-xl bg-white px-3 py-2 font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-60"
          >
            {busy === 'github' ? 'Redirecting…' : 'Continue with GitHub'}
          </button>
          <button
            onClick={() => start('google')}
            disabled={busy !== null}
            className="mt-2 w-full rounded-xl border border-white/20 px-3 py-2 font-semibold hover:bg-white/10 disabled:opacity-60"
          >
            {busy === 'google' ? 'Redirecting…' : 'Continue with Google'}
          </button>
          {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
          <p className="mt-3 text-xs text-zinc-400">
            We only store your name, email and picture.{' '}
            <Link href="/privacy" className="underline">Privacy</Link>
          </p>
        </div>
      </details>
    )
  }

  const { user } = data
  return (
    <details className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm font-semibold backdrop-blur hover:bg-white/20">
        {user.image ? (
          // Plain <img>: avatars come from GitHub/Google, no need for next/image setup
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.image} alt="" className="h-7 w-7 rounded-full" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
            {user.name.charAt(0).toUpperCase()}
          </span>
        )}
        {user.name.split(' ')[0]}
      </summary>
      <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-white/10 bg-zinc-900 p-3 text-sm shadow-xl">
        <p className="truncate font-semibold">{user.name}</p>
        <p className="truncate text-xs text-zinc-400">{user.email}</p>
        <button
          onClick={() => signOut()}
          className="mt-3 w-full rounded-xl border border-white/20 px-3 py-2 font-semibold hover:bg-white/10"
        >
          Sign out
        </button>
        <Link href="/privacy" className="mt-2 block text-center text-xs text-zinc-400 underline">
          Privacy
        </Link>
      </div>
    </details>
  )
}