// Who is looking, from the one description the shells draw from (see server/interface/viewer.ts).
// No component tests a role or an ability: it reads the sides and the entries it was given.
import type { NavItem, ShellName } from '../../shared/navigation'

export interface Viewer {
  signedIn: boolean
  name?: string
  membersName?: string
  sides: ('audience' | 'members' | 'console' | 'admin' | 'live')[]
  navigation: (NavItem & { shell: ShellName })[]
  /** Something the person holds needs a stronger sign-in: two-step to set up, or their passkey to use. */
  strongerSignIn?: 'set-up' | 'confirm'
  /** The shift the person is on now (UI-05): a translation key and values, its end, and its part of Tonight. */
  onShift?: { performanceId: string, label: string, params?: Record<string, string>, until: number, to: string }
}

// The entry's own page, or a page below it (`/admin/x` is not under `/admin/xy`); a shell's home
// (`/admin`, `/members`) covers only itself, since holding it says nothing about the pages below.
function within(to: string, entry: string): boolean {
  const path = to.split(/[?#]/)[0]!.replace(/\/$/, '') || '/'
  const home = entry.split('/').filter(Boolean).length <= 1
  return path === entry || (!home && path.startsWith(`${entry}/`))
}

const ANONYMOUS: Viewer = { signedIn: false, sides: ['audience'], navigation: [] }

export function useViewer() {
  const fetched = useAPI<Viewer>('/api/core/viewer', { key: 'core:viewer', default: () => ANONYMOUS })
  const viewer = computed(() => fetched.data.value ?? ANONYMOUS)
  return {
    viewer,
    status: fetched.status,
    refresh: fetched.refresh,
    has: (side: Viewer['sides'][number]) => viewer.value.sides.includes(side),
    entries: (shell: ShellName) => viewer.value.navigation.filter(e => e.shell === shell),
    /** Whether an address will open for this person: it sits under an entry they were given, so a link to it may be offered. */
    opens: (to: string) => viewer.value.navigation.some(e => within(to, e.to)),
  }
}
