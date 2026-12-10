import type { Database } from "./db.ts"
import { MIGRATIONS, type Migration } from "./migrations.ts"

const LEDGER = `CREATE TABLE IF NOT EXISTS d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`

/** Apply the migrations the database lacks, each in one transaction. */
export async function migrate(
  db: Database,
  migrations: Migration[] = MIGRATIONS
): Promise<string[]> {
  await db.batch([db.prepare(LEDGER)])
  const { results } = await db
    .prepare("SELECT name FROM d1_migrations")
    .all<{ name: string }>()
  const done = new Set(results.map((r) => r.name))
  const applied: string[] = []
  for (const m of migrations) {
    if (done.has(m.name)) continue
    await db.batch([
      ...m.sql.map((sql) => db.prepare(sql)),
      db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(m.name),
    ])
    applied.push(m.name)
  }
  return applied
}
