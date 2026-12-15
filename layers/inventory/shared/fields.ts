// The field shapes every Inventory schema is built from, so the screens and routes agree on them.
import { z } from 'zod'

export const id = z.string().min(1).max(40) // not-policy: shape bound
export const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: the shape of YYYY-MM-DD
export const text = (max: number) => z.string().trim().max(max).nullish().transform(v => v || null)
