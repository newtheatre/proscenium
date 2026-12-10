import type { ShellNavigation } from './useNavigation'

/** The ids of the console's everyday entries the viewer may open, read from the menu the shell already loaded. */
export function useConsoleEntries() {
  const { data } = useNuxtData<ShellNavigation>('core:navigation:console')
  return computed(() => new Set((data.value?.groups ?? []).flatMap(g => g.everyday.map(e => e.id))))
}
