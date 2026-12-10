/**
 * The slice of D1's API the store uses. D1Database fits it, and so does a
 * test double, so this package needs no Workers types.
 */
export interface Statement {
  bind(...values: unknown[]): Statement
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
}
export interface Database {
  prepare(sql: string): Statement
  batch(statements: Statement[]): Promise<unknown[]>
}
