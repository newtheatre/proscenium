// EL-01: the default electorate names facts the site can answer; one of a switched-off module holds for nobody.
import { isEnabled, useSetting } from '#kit'
import { useRegistry } from '#kit/registry'

export default {
  async check() {
    const refs = await useSetting('elections.defaults.electorate') as string[]
    const facts = useRegistry().facts
    const off: string[] = []
    for (const ref of refs.filter(r => r.startsWith('fact:'))) {
      const declared = facts.get(ref.slice('fact:'.length))
      if (!declared || !await isEnabled(declared.module)) off.push(ref)
    }
    if (!off.length) return { state: 'ok', sentence: 'Who may vote in a new election can be checked.' }
    return { state: 'warning', sentence: `Who may vote in a new election names something nobody can meet now: ${off.join(', ')}.`, remedy: 'Switch its module on, or change who may vote in the Elections settings.', to: '/admin/modules/elections' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
