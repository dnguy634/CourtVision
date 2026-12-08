import { sql } from 'drizzle-orm'
import {
  bigserial, boolean, char, date, index, integer, jsonb, numeric,
  pgTable, smallint, text, timestamp, unique, check,
} from 'drizzle-orm/pg-core'

// Players, kept in sync by the daily ingest job
export const players = pgTable('players', {
  playerId: integer('player_id').primaryKey(), // NBA's own player ID
  fullName: text('full_name').notNull(),
  team: char('team', { length: 3 }),
  isActive: boolean('is_active').notNull().default(true),
})

// Each trained model, so versions can be compared over time
export const modelVersions = pgTable('model_versions', {
  version: text('version').primaryKey(), // e.g. 'v1-2026-12'
  trainedAt: timestamp('trained_at', { withTimezone: true }).notNull(),
  testMae: numeric('test_mae', { precision: 5, scale: 2 }),
  testCoverage: numeric('test_coverage', { precision: 5, scale: 3 }),
  notes: text('notes'),
})

// One official prediction per player, per game, per model version
export const predictions = pgTable(
  'predictions',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    playerId: integer('player_id').notNull().references(() => players.playerId),
    gameId: text('game_id').notNull(),
    gameDate: date('game_date').notNull(),
    opponent: char('opponent', { length: 3 }).notNull(),
    isHome: boolean('is_home').notNull(),
    modelVersion: text('model_version').notNull().references(() => modelVersions.version),
    predictedPoints: numeric('predicted_points', { precision: 5, scale: 2 }).notNull(),
    rangeLow: numeric('range_low', { precision: 5, scale: 2 }).notNull(), // 10th percentile
    rangeHigh: numeric('range_high', { precision: 5, scale: 2 }).notNull(), // 90th percentile
    features: jsonb('features'), // snapshot of the model inputs
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    // filled in after the game
    status: text('status').notNull().default('pending'), // pending | scored | void (didn't play)
    actualPoints: smallint('actual_points'),
    actualMinutes: numeric('actual_minutes', { precision: 4, scale: 1 }),
    scoredAt: timestamp('scored_at', { withTimezone: true }),
    absError: numeric('abs_error', { precision: 5, scale: 2 }).generatedAlwaysAs(
      sql`ABS(actual_points - predicted_points)`,
    ),
    inRange: boolean('in_range').generatedAlwaysAs(sql`actual_points BETWEEN range_low AND range_high`),
  },
  (t) => [
    unique('predictions_player_game_model').on(t.playerId, t.gameId, t.modelVersion),
    index('predictions_status_date_idx').on(t.status, t.gameDate),
    index('predictions_player_date_idx').on(t.playerId, t.gameDate.desc()),
    check('predictions_status_check', sql`${t.status} IN ('pending', 'scored', 'void')`),
  ],
)