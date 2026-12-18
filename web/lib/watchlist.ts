// Watchlists and line checks. Server-side only (uses DATABASE_URL).
import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/db'
import { lineChecks, players, watchlistItems } from '@/db/schema'
import { MODEL_VERSION } from '@/lib/accuracy'

// Within this many points of the line, the model has no real opinion: record a "pass"
export const PASS_MARGIN = 1

export type Lean = 'over' | 'under' | 'pass'

export function leanFor(predicted: number, line: number): Lean {
  const diff = predicted - line
  if (Math.abs(diff) < PASS_MARGIN) return 'pass'
  return diff > 0 ? 'over' : 'under'
}

// NBA dates follow US Eastern time: a 7:30 PM PT tip-off is still "today" in New York
export function todayET(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()) // YYYY-MM-DD
}

export async function findPlayerId(name: string): Promise<number | null> {
  const rows = await db
    .select({ id: players.playerId })
    .from(players)
    .where(eq(players.fullName, name))
    .limit(1)
  return rows[0]?.id ?? null
}

// ---- Watchlist ----------------------------------------------------------------

export async function getWatchlistNames(userId: string): Promise<string[]> {
  const rows = await db
    .select({ name: players.fullName })
    .from(watchlistItems)
    .innerJoin(players, eq(players.playerId, watchlistItems.playerId))
    .where(eq(watchlistItems.userId, userId))
  return rows.map((r) => r.name)
}

export async function addToWatchlist(userId: string, playerId: number) {
  await db.insert(watchlistItems).values({ userId, playerId }).onConflictDoNothing()
}

export async function removeFromWatchlist(userId: string, playerId: number) {
  await db
    .delete(watchlistItems)
    .where(and(eq(watchlistItems.userId, userId), eq(watchlistItems.playerId, playerId)))
}

export type WatchlistRow = {
  player: string
  team: string | null
  // The model's official prediction for this player's next game, if the daily job has made one
  date: string | null
  opp: string | null
  home: boolean | null
  predicted: number | null
  low: number | null
  high: number | null
}

export async function getWatchlist(userId: string): Promise<WatchlistRow[]> {
  const result = await db.execute<WatchlistRow>(sql`
    SELECT p.full_name                         AS player,
           p.team                              AS team,
           to_char(nx.game_date, 'YYYY-MM-DD') AS date,
           nx.opponent                         AS opp,
           nx.is_home                          AS home,
           nx.predicted_points::float8         AS predicted,
           nx.range_low::float8                AS low,
           nx.range_high::float8               AS high
    FROM watchlist_items w
    JOIN players p ON p.player_id = w.player_id
    -- For each watched player, the earliest official prediction that hasn't been played yet
    LEFT JOIN LATERAL (
      SELECT * FROM predictions pr
      WHERE pr.player_id = w.player_id
        AND pr.model_version = ${MODEL_VERSION}
        AND pr.status = 'pending'
        AND pr.game_date >= ${todayET()}
      ORDER BY pr.game_date
      LIMIT 1
    ) nx ON true
    WHERE w.user_id = ${userId}
    ORDER BY p.full_name
  `)
  return result.rows
}

// ---- Line checks ----------------------------------------------------------------

export async function saveLineCheck(check: {
  userId: string
  playerId: number
  gameDate: string
  opponent: string
  isHome: boolean
  line: number
  predicted: number
  lean: Lean
}) {
  const values = {
    userId: check.userId,
    playerId: check.playerId,
    gameDate: check.gameDate,
    opponent: check.opponent,
    isHome: check.isHome,
    line: check.line.toFixed(1), // numeric columns take strings, so no float rounding sneaks in
    predictedPoints: check.predicted.toFixed(2),
    lean: check.lean,
  }
  await db
    .insert(lineChecks)
    .values(values)
    .onConflictDoUpdate({
      target: [lineChecks.userId, lineChecks.playerId, lineChecks.gameDate],
      set: { line: values.line, predictedPoints: values.predictedPoints, lean: values.lean, createdAt: new Date() },
    })
}

export type LineCheckResult = 'win' | 'loss' | 'push' | 'pass' | 'void' | 'pending'

export type LineCheckRow = {
  player: string
  date: string
  opp: string
  home: boolean
  line: number
  predicted: number
  lean: Lean
  actual: number | null
  result: LineCheckResult
}

// Grading happens here, at read time: no extra job, always in sync with the daily grader
const RESULT_SQL = sql`
  CASE
    WHEN lc.lean = 'pass'                         THEN 'pass'
    WHEN pr.status = 'void'                       THEN 'void'
    WHEN pr.status IS DISTINCT FROM 'scored'      THEN 'pending'
    WHEN pr.actual_points = lc.line               THEN 'push'
    WHEN (lc.lean = 'over') = (pr.actual_points > lc.line) THEN 'win'
    ELSE 'loss'
  END`

export async function getLineChecks(userId: string, limit = 25): Promise<LineCheckRow[]> {
  const result = await db.execute<LineCheckRow>(sql`
    SELECT p.full_name                         AS player,
           to_char(lc.game_date, 'YYYY-MM-DD') AS date,
           lc.opponent                         AS opp,
           lc.is_home                          AS home,
           lc.line::float8                     AS line,
           lc.predicted_points::float8         AS predicted,
           lc.lean                             AS lean,
           pr.actual_points::int               AS actual,
           ${RESULT_SQL}                       AS result
    FROM line_checks lc
    JOIN players p ON p.player_id = lc.player_id
    -- The official prediction row for the same player and day carries the final box score
    LEFT JOIN predictions pr
      ON pr.player_id = lc.player_id
     AND pr.game_date = lc.game_date
     AND pr.model_version = ${MODEL_VERSION}
    WHERE lc.user_id = ${userId}
    ORDER BY lc.game_date DESC, lc.created_at DESC
    LIMIT ${limit}
  `)
  return result.rows
}

export type LeanRecord = { wins: number; losses: number; pushes: number; pending: number }

export async function getLeanRecord(userId: string): Promise<LeanRecord> {
  const result = await db.execute<LeanRecord>(sql`
    WITH graded AS (
      SELECT ${RESULT_SQL} AS result
      FROM line_checks lc
      LEFT JOIN predictions pr
        ON pr.player_id = lc.player_id
       AND pr.game_date = lc.game_date
       AND pr.model_version = ${MODEL_VERSION}
      WHERE lc.user_id = ${userId}
    )
    SELECT COUNT(*) FILTER (WHERE result = 'win')::int     AS wins,
           COUNT(*) FILTER (WHERE result = 'loss')::int    AS losses,
           COUNT(*) FILTER (WHERE result = 'push')::int    AS pushes,
           COUNT(*) FILTER (WHERE result = 'pending')::int AS pending
    FROM graded
  `)
  return result.rows[0]
}
