import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { nextCookies } from 'better-auth/next-js'
import { db } from '@/db'
import { account, session, user, verification } from '@/db/schema'

// Server-side auth. Better Auth reads BETTER_AUTH_URL and BETTER_AUTH_SECRET
// from the environment on its own.
export const auth = betterAuth({
  // Store users and sessions in our Neon Postgres through Drizzle.
  // transaction stays off (the default): the neon-http driver can't run them.
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),

  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },

  // Same email on GitHub and Google = same CourtVision user, not two accounts.
  // Safe because both providers only hand us verified emails.
  account: {
    accountLinking: { enabled: true, trustedProviders: ['github', 'google'] },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30, // stay signed in for 30 days
    // Keep a signed copy of the session in a cookie for 5 minutes,
    // so most page loads skip a database round trip.
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },

  // Lets server code set cookies (keep this last in the list)
  plugins: [nextCookies()],
})
