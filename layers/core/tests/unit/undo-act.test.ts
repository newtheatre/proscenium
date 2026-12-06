// useUndo().act: one act, its refresh, its Undo and its refusal, as every screen with a reversible act needs.
import { beforeEach, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { RefusalView } from '../../app/utils/refusal'

interface Toast { title?: string, description?: string, color?: string, actions?: { onClick: () => Promise<void> }[] }
const toasts: Toast[] = []
beforeEach(() => {
  toasts.length = 0
  vi.stubGlobal('useToast', () => ({ add: (toast: Toast) => toasts.push(toast) }))
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e as RefusalView }))
  vi.stubGlobal('translate', (key: string) => key)
})
const { useUndo } = await import('../../app/composables/useUndo')
const refused = (reason: string): RefusalView => ({ status: 409, code: 'test.refused', reason, remedy: 'Try later.' })

it('runs the act, refreshes, and offers Undo that reverses it and refreshes again', async () => {
  const done: string[] = []
  const ok = await useUndo().act({ run: async () => done.push('run'), done: 'Retired', undo: async () => done.push('undo'), refresh: () => done.push('refresh') })
  expect(ok).toBe(true)
  expect(done).toEqual(['run', 'refresh'])
  expect(toasts).toHaveLength(1)
  expect(toasts[0]).toMatchObject({ title: 'Retired', color: 'success' })
  await toasts[0]!.actions![0]!.onClick()
  expect(done).toEqual(['run', 'refresh', 'undo', 'refresh'])
  expect(toasts[1]).toMatchObject({ title: 'core.undo.done' })
})

it('says done without Undo when the act has no reverse', async () => {
  await useUndo().act({ run: async () => {}, done: 'Sent' })
  expect(toasts).toEqual([expect.objectContaining({ title: 'Sent', color: 'success' })])
  expect(toasts[0]!.actions).toBeUndefined()
})

it('puts a refusal where the screen shows it, clearing the last one first, and neither refreshes nor says done', async () => {
  const shown = ref<RefusalView | null>(refused('An older refusal.'))
  const refresh = vi.fn()
  const ok = await useUndo().act({ run: () => Promise.reject(refused('It has sales.')), done: 'Retired', refresh, refused: shown })
  expect(ok).toBe(false)
  expect(shown.value?.reason).toBe('It has sales.')
  expect(refresh).not.toHaveBeenCalled()
  expect(toasts).toEqual([])
})

it('shows a refusal as a toast when the screen has nowhere of its own for it', async () => {
  await useUndo().act({ run: () => Promise.reject(refused('It has sales.')), done: 'Retired' })
  expect(toasts).toEqual([expect.objectContaining({ title: 'It has sales.', description: 'Try later.', color: 'error' })])
})
