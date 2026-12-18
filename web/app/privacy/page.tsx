import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy — CourtVision' }

// Plain-language privacy policy. Google requires a link to one before the
// sign-in app can be published.
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <Link href="/" className="text-sm underline">← Back to CourtVision</Link>
      <h1 className="mt-6 font-[family-name:var(--font-bricolage)] text-4xl font-bold">Privacy</h1>
      <p className="mt-2 text-sm opacity-70">Last updated: December 18, 2026</p>

      <div className="mt-8 space-y-6 leading-relaxed">
        <section>
          <h2 className="text-xl font-semibold">What we collect</h2>
          <p className="mt-2">
            Signing in is optional. If you sign in with GitHub or Google, CourtVision stores
            your name, email address and profile picture from that account, plus a session
            record (with your browser&apos;s user agent and IP address) that keeps you signed in.
            If you save players to a watchlist, we store that list too.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">How we use it</h2>
          <p className="mt-2">
            Only to sign you in and show your saved data. We don&apos;t sell or share it,
            send marketing email, or use it for ads. We don&apos;t read your GitHub
            repositories or Google data. Sign-in only asks for basic profile access.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">Questions you ask the chat assistant</h2>
          <p className="mt-2">
            Chat messages are sent to Anthropic&apos;s Claude API to generate answers. They
            aren&apos;t linked to your account or saved by CourtVision.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">Where it&apos;s stored</h2>
          <p className="mt-2">
            In a Postgres database hosted by Neon in the United States. The site is hosted on Vercel.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-semibold">Deleting your data</h2>
          <p className="mt-2">
            Email{' '}
            <a href="mailto:dwinning909@gmail.com" className="underline">dwinning909@gmail.com</a>{' '}
            and your account and everything linked to it will be deleted.
          </p>
        </section>
      </div>
    </main>
  )
}
