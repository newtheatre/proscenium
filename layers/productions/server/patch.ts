// The SET clause of a partial change: each field given, by its column; booleans stored as 0 or 1.
export function setsFrom<K extends string>(patch: object, columns: Record<K, string>): { sets: string[], params: unknown[] } {
  const sets: string[] = []
  const params: unknown[] = []
  for (const key of Object.keys(columns) as K[]) {
    const value = (patch as Record<string, unknown>)[key]
    if (value === undefined) continue
    sets.push(`${columns[key]} = ?`)
    params.push(typeof value === 'boolean' ? (value ? 1 : 0) : value ?? null)
  }
  return { sets, params }
}
