/** A Database over node:sqlite, so the store's SQL is tested on real SQLite. */
import { DatabaseSync } from "node:sqlite"
import type { Database, Statement } from "./db.ts"

export function memoryDatabase(): Database & { raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:")
  const statement = (sql: string, values: unknown[] = []): Statement & {
    run(): { results: unknown[] }
  } => ({
    bind: (...v) => statement(sql, v),
    all: async <T,>() => ({
      results: raw.prepare(sql).all(...(values as never[])) as T[],
    }),
    run: () => {
      const s = raw.prepare(sql)
      return { results: s.columns().length ? s.all(...(values as never[])) : (s.run(...(values as never[])), []) }
    },
  })
  return {
    raw,
    prepare: (sql) => statement(sql),
    batch: async (statements) => {
      raw.exec("BEGIN")
      try {
        const out = statements.map((s) => (s as ReturnType<typeof statement>).run())
        raw.exec("COMMIT")
        return out
      } catch (e) {
        raw.exec("ROLLBACK")
        throw e
      }
    },
  }
}
