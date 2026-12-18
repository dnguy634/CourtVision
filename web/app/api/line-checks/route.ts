import { NextRequest } from 'next/server'
import { callBackend } from '@/lib/backend'
import { getUserId } from '@/lib/session'
import { findPlayerId, leanFor, saveLineCheck, todayET } from '@/lib/watchlist'

// POST /api/line-checks  { "player": "Tyrese Maxey", "opp": "BOS", "date": "2026-12-19", "line": 24.5 }
export async function POST(request: NextRequest) {
  const userId = await getUserId(request.headers)
  if (!userId) return Response.json({ error: 'Sign in to track leans' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const player = typeof body?.player === 'string' ? body.player : ''
  const opp = typeof body?.opp === 'string' ? body.opp : ''
  const date = typeof body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : ''
  const line = Number(body?.line)

  if (!player || !opp || !date) return Response.json({ error: 'Missing player, opponent or date' }, { status: 400 })
  if (!Number.isFinite(line) || line <= 0 || line >= 100) {
    return Response.json({ error: 'Line must be a number between 0 and 100' }, { status: 400 })
  }
  // Leans only count if they're logged before the game, not after the result is known
  if (date < todayET()) return Response.json({ error: 'That game has already been played' }, { status: 400 })

  const playerId = await findPlayerId(player)
  if (!playerId) return Response.json({ error: 'Unknown player' }, { status: 400 })

  // Recompute the prediction on the server instead of trusting a number sent by the browser
  const predictResponse = await callBackend('/predict', new URLSearchParams({ player, opp, date }))
  const prediction = await predictResponse.json()
  if (!predictResponse.ok) {
    return Response.json({ error: prediction.error ?? 'Prediction failed' }, { status: predictResponse.status })
  }

  const predicted = Number(prediction.points)
  const lean = leanFor(predicted, line)
  await saveLineCheck({
    userId, playerId, gameDate: date, opponent: prediction.opponent, isHome: Boolean(prediction.home),
    line, predicted, lean,
  })
  return Response.json({ lean, predicted, line })
}
