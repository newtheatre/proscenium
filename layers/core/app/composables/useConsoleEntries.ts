import type { ShellNavigation } from './useNavigation'

/** The ids of the console's everyday entries the viewer may open, read from the menu the shell already loaded. */
export function useConsoleEntries() {
  const { data } = useNuxtData<ShellNavigation>('core:navigation:console')
  return computed(() => new Set((data.value?.groups ?? []).flatMap(g => g.everyday.map(e => e.id))))
}

/** Whether a console address sits under an entry the viewer may open, so a link to it may be offered. */
export function useConsoleOpens() {
  const { data } = useNuxtData<ShellNavigation>('core:navigation:console')
  const starts = computed(() => (data.value?.groups ?? []).flatMap(g => [...g.everyday, ...g.setup]).map(e => e.to.replace(/\/$/, '')))
  return (to: string) => {
    const path = to.split(/[?#]/)[0]!.replace(/\/$/, '')
    return starts.value.some(entry => path === entry || path.startsWith(`${entry}/`))
  }
}
