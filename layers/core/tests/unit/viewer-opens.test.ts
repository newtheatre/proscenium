// useViewer().opens: a page may offer a link only where the address will open, read from the entries
// the server gave the person rather than from an ability tested in the browser.
import { expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'

const navigation = [
  { id: 'admin', label: 'Overview', to: '/admin', shell: 'admin' },
  { id: 'rehearsals', label: 'Rehearsals', to: '/admin/modules/rehearsals', shell: 'admin' },
  { id: 'members', label: 'Home', to: '/members', shell: 'members' },
  { id: 'calls', label: 'Calls', to: '/members/rehearsals', shell: 'members' },
]
vi.stubGlobal('computed', computed)
vi.stubGlobal('useAPI', () => ({ data: ref({ signedIn: true, sides: ['members', 'admin'], navigation }), status: ref('success'), refresh: async () => {} }))
const { useViewer } = await import('../../app/composables/useViewer')

it('opens an entry and the pages below it, with or without a query', () => {
  const { opens } = useViewer()
  expect(opens('/admin/modules/rehearsals')).toBe(true)
  expect(opens('/admin/modules/rehearsals/call-kinds')).toBe(true)
  expect(opens('/admin/modules/rehearsals?tab=kinds')).toBe(true)
  expect(opens('/members/rehearsals/call_1/')).toBe(true)
})

it('does not stretch an entry to a neighbour that starts with the same letters', () => {
  expect(useViewer().opens('/admin/modules/rehearsals-extra')).toBe(false)
})

it('takes a shell home as covering only itself, not every page in the shell', () => {
  const { opens } = useViewer()
  expect(opens('/admin')).toBe(true)
  expect(opens('/admin/modules/spaces')).toBe(false)
  expect(opens('/members/availability')).toBe(false)
})
