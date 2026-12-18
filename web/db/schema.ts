import { relations, sql } from 'drizzle-orm'
import {
  bigserial, boolean, char, date, index, integer, jsonb, numeric,
  pgTable, primaryKey, smallint, text, timestamp, unique, check,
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

// ---------------------------------------------------------------------------
// Accounts (Better Auth). These four tables follow Better Auth's required
// shape, so don't rename columns. Generated with the Better Auth CLI.
// ---------------------------------------------------------------------------

// One row per person, no matter how many sign-in methods they link
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'), // profile picture URL from GitHub/Google
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().$onUpdate(() => new Date()).notNull(),
})

// One row per signed-in browser; the cookie holds the token
export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').$onUpdate(() => new Date()).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_userId_idx').on(t.userId)],
)

// One row per sign-in method (GitHub, Google) linked to a user
export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(), // the user's ID at GitHub/Google
    providerId: text('provider_id').notNull(), // 'github' | 'google'
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'), // unused: we only offer social sign-in
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').$onUpdate(() => new Date()).notNull(),
  },
  (t) => [index('account_userId_idx').on(t.userId)],
)

// Short-lived values, e.g. the OAuth "state" that guards against forged callbacks
export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
)

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}))

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}))

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}))

// ---------------------------------------------------------------------------
// Watchlists and line checks (milestone 15)
// ---------------------------------------------------------------------------

// Players a user follows. The composite primary key means each player is saved once per user.
export const watchlistItems = pgTable(
  'watchlist_items',
  {
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    playerId: integer('player_id').notNull().references(() => players.playerId),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.playerId] })],
)

// A points line a user checked, and which way the model leaned at that moment.
// Graded at read time by joining to the official prediction for the same player and date.
export const lineChecks = pgTable(
  'line_checks',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    playerId: integer('player_id').notNull().references(() => players.playerId),
    gameDate: date('game_date').notNull(),
    opponent: char('opponent', { length: 3 }).notNull(),
    isHome: boolean('is_home').notNull(),
    line: numeric('line', { precision: 4, scale: 1 }).notNull(),
    predictedPoints: numeric('predicted_points', { precision: 5, scale: 2 }).notNull(), // what the user saw
    lean: text('lean').notNull(), // over | under | pass
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Checking the same game again replaces the old line instead of stacking duplicates
    unique('line_checks_user_player_date').on(t.userId, t.playerId, t.gameDate),
    index('line_checks_user_date_idx').on(t.userId, t.gameDate.desc()),
    check('line_checks_lean_check', sql`${t.lean} IN ('over', 'under', 'pass')`),
  ],
)
