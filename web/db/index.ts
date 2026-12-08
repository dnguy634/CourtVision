import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema'

// One HTTP-based client, safe for serverless: no connection pool to exhaust
export const db = drizzle(neon(process.env.DATABASE_URL!), { schema })