import { NextRequest } from 'next/server'
import { getUserId } from '@/lib/session'
import { addToWatchlist, findPlayerId, getWatchlistNames, removeFromWatchlist } from '@/lib/watchlist'

const signInRequired = () => Response.json({ error: 'Sign in to use a watchlist' }, { status: 401 })

// GET /api/watchlist -> { players: ["Tyrese Maxey", ...] }
export async function GET(request: NextRequest) {
  const userId = await getUserId(request.headers)
  if (!userId) return signInRequired()
  return Response.json({ players: await getWatchlistNames(userId) })
}

// POST /api/watchlist  { "player": "Tyrese Maxey" }
export async function POST(request: NextRequest) {
  const userId = await getUserId(request.headers)
  if (!userId) return signInRequired()
  const body = await request.json().catch(() => null)
  const playerId = typeof body?.player === 'string' ? await findPlayerId(body.player) : null
  if (!playerId) return Response.json({ error: 'Unknown player' }, { status: 400 })
  await addToWatchlist(userId, playerId)
  return Response.json({ ok: true })
}

// DELETE /api/watchlist?player=Tyrese%20Maxey
export async function DELETE(request: NextRequest) {
  const userId = await getUserId(request.headers)
  if (!userId) return signInRequired()
  const name = request.nextUrl.searchParams.get('player')
  const playerId = name ? await findPlayerId(name) : null
  if (!playerId) return Response.json({ error: 'Unknown player' }, { status: 400 })
  await removeFromWatchlist(userId, playerId)
  return Response.json({ ok: true })
}
