import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '@/lib/auth'

// One catch-all route serves every auth endpoint:
// /api/auth/sign-in/social, /api/auth/callback/github, /api/auth/get-session, ...
export const { GET, POST } = toNextJsHandler(auth)
