import { type Kysely, sql } from 'kysely';
import type { DB } from 'kysely-codegen';

/**
 * Shared trigger function: any table with an `updated_at` column attaches
 * a BEFORE UPDATE trigger pointing at this. Keep it first in the
 * migration order so later tables can rely on it.
 */
export async function up(db: Kysely<DB>): Promise<void> {
  await sql`
        CREATE OR REPLACE FUNCTION set_updated_at()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $$ language 'plpgsql';
    `.execute(db);
}

export async function down(db: Kysely<DB>): Promise<void> {
  await sql`DROP FUNCTION IF EXISTS set_updated_at;`.execute(db);
}
