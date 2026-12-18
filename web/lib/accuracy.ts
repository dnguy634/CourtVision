// Read-only queries for the model's live track record. Server-side only (uses DATABASE_URL).
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const MODEL_VERSION = "v1";

export type AccuracySummary = {
  graded: number;          // predictions with a final result
  voided: number;          // player didn't play
  pending: number;         // game not final yet
  mae: number | null;      // average points off
  coverage: number | null; // share of results inside the 80% range
  withinFive: number | null;
  since: string | null;    // first graded game date
  testMae: number | null;  // from training, for comparison
  testCoverage: number | null;
};

export type WeeklyAccuracy = { week: string; games: number; mae: number; coverage: number };

export type ErrorBucket = { bucket: string; count: number };

export type TrackRecordRow = {
  date: string;
  opp: string;
  home: boolean;
  predicted: number;
  low: number;
  high: number;
  actual: number;
  inRange: boolean;
};

export async function getAccuracySummary(): Promise<AccuracySummary> {
  const [stats, model] = await Promise.all([
    db.execute<Omit<AccuracySummary, "testMae" | "testCoverage">>(sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'scored')::int   AS graded,
        COUNT(*) FILTER (WHERE status = 'void')::int     AS voided,
        COUNT(*) FILTER (WHERE status = 'pending')::int  AS pending,
        AVG(abs_error)::float8                           AS mae,
        AVG(in_range::int)::float8                       AS coverage,
        AVG((abs_error <= 5)::int)::float8               AS "withinFive",
        to_char(MIN(game_date) FILTER (WHERE status = 'scored'), 'YYYY-MM-DD') AS since
      FROM predictions
      WHERE model_version = ${MODEL_VERSION}
    `),
    db.execute<{ testMae: number | null; testCoverage: number | null }>(sql`
      SELECT test_mae::float8 AS "testMae", test_coverage::float8 AS "testCoverage"
      FROM model_versions WHERE version = ${MODEL_VERSION}
    `),
  ]);
  return { ...stats.rows[0], testMae: model.rows[0]?.testMae ?? null, testCoverage: model.rows[0]?.testCoverage ?? null };
}

export async function getWeeklyAccuracy(): Promise<WeeklyAccuracy[]> {
  const result = await db.execute<WeeklyAccuracy>(sql`
    SELECT to_char(week, 'YYYY-MM-DD') AS week,
           games_scored::int           AS games,
           mae::float8                 AS mae,
           coverage::float8            AS coverage
    FROM model_accuracy
    WHERE model_version = ${MODEL_VERSION}
    ORDER BY week
  `);
  return result.rows;
}

export async function getErrorBuckets(): Promise<ErrorBucket[]> {
  const result = await db.execute<ErrorBucket>(sql`
    SELECT CASE
             WHEN abs_error < 2  THEN '0–2'
             WHEN abs_error < 5  THEN '2–5'
             WHEN abs_error < 10 THEN '5–10'
             ELSE '10+'
           END AS bucket,
           COUNT(*)::int AS count
    FROM predictions
    WHERE status = 'scored' AND model_version = ${MODEL_VERSION}
    GROUP BY 1
  `);
  const order = ["0–2", "2–5", "5–10", "10+"];
  return order.map((bucket) => ({ bucket, count: result.rows.find((r) => r.bucket === bucket)?.count ?? 0 }));
}

export async function getTrackRecord(playerName: string, limit = 10): Promise<TrackRecordRow[]> {
  const result = await db.execute<TrackRecordRow>(sql`
    SELECT to_char(pr.game_date, 'YYYY-MM-DD') AS date,
           pr.opponent                         AS opp,
           pr.is_home                          AS home,
           pr.predicted_points::float8         AS predicted,
           pr.range_low::float8                AS low,
           pr.range_high::float8               AS high,
           pr.actual_points::int               AS actual,
           pr.in_range                         AS "inRange"
    FROM predictions pr
    JOIN players p USING (player_id)
    WHERE p.full_name = ${playerName}
      AND pr.status = 'scored'
      AND pr.model_version = ${MODEL_VERSION}
    ORDER BY pr.game_date DESC
    LIMIT ${limit}
  `);
  return result.rows;
}

export type PlayerAccuracy = {
  player: string;
  graded: number;
  mae: number | null;
  coverage: number | null;
  avgPredicted: number | null;
  avgActual: number | null;
};

// One player's graded record: how far off on average, and how often the result landed in range
export async function getPlayerAccuracy(playerName: string): Promise<PlayerAccuracy> {
  const result = await db.execute<Omit<PlayerAccuracy, "player">>(sql`
    SELECT COUNT(*)::int                      AS graded,
           AVG(pr.abs_error)::float8          AS mae,
           AVG(pr.in_range::int)::float8      AS coverage,
           AVG(pr.predicted_points)::float8   AS "avgPredicted",
           AVG(pr.actual_points)::float8      AS "avgActual"
    FROM predictions pr
    JOIN players p USING (player_id)
    WHERE p.full_name = ${playerName}
      AND pr.status = 'scored'
      AND pr.model_version = ${MODEL_VERSION}
  `);
  return { player: playerName, ...result.rows[0] };
}