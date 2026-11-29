// What the tables' check constraints share: a quoted list of allowed values, and a London date's shape.
import { sql } from 'drizzle-orm'

export const inList = (values: readonly string[]) => sql.raw(values.map(v => `'${v}'`).join(', '))
export const DAY = sql.raw('\'[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]\'')
