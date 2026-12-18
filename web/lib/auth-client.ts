import { createAuthClient } from 'better-auth/react'

// Browser-side auth helpers. No baseURL needed: the API lives on the same site.
export const authClient = createAuthClient()

export const { signIn, signOut, useSession } = authClient
