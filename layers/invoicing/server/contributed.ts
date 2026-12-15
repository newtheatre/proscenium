// The value one module contributed to a point, or null when that module contributes none (or is off).
import { usePoint } from '#kit'

export async function contributed<V>(point: string, module: string): Promise<V | null> {
  return (await usePoint<V>(point)).find(c => c.module === module)?.value ?? null
}
