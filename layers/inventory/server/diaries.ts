// The diaries of other modules that are on (INV-41), loaded once for a window's predicates.
import { usePoint } from '#kit'
import type { Diary } from './points/diary'

export async function diaries(): Promise<Diary[]> {
  return (await usePoint<Diary>('inventory.diary')).map(c => c.value)
}
