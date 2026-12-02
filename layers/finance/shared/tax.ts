// The bounds of a tax code, shared by the Tax codes screen and its routes (F-A2).
import { z } from 'zod'

/** The shape of a tax code, for every module that names one. */
export const TAX_CODE = /^[a-z][a-z0-9-]{0,31}$/ // not-policy: the shape of a code

export const TAX_CODE_INPUT = {
  code: z.string().trim().regex(TAX_CODE),
  label: z.string().trim().min(1).max(60), // not-policy: a label's bound
  // Basis points: 2000 is 20%. Nothing charges more than the price.
  rate: z.number().int().min(0).max(10000), // not-policy: a percentage's bounds
}

/** A rate in basis points as a percentage in the language, such as "20%" or "12.5%". */
export function taxRate(basisPoints: number, language: string): string {
  return new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 2 }).format(basisPoints / 10_000) // not-policy: basis points to a fraction
}
