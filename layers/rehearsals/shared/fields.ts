// The field shapes Rehearsals' routes share: an id, and optional words trimmed to null when empty.
import { z } from 'zod'

export const id = z.string().min(1).max(40) // not-policy: an id's length
export const words = (max: number) => z.string().trim().max(max).nullish().transform(v => v || null)
