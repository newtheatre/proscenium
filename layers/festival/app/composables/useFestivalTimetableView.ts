// The timetable's List or Grid (P2): the address wins, so a shared link shows what was shared; then the
// visitor's last choice, in a cookie so the server draws it too; with neither, the screen's width decides.
export type TimetableView = 'list' | 'grid'
export const TIMETABLE_VIEW_COOKIE = 'proscenium-timetable-view'
const KEEP_DAYS = 365 // not-policy: how long a display choice lasts in this browser
const DAY_SECONDS = 86_400 // not-policy: seconds in a day, for the cookie's age

export const timetableViewOf = (value: unknown): TimetableView | null => value === 'list' || value === 'grid' ? value : null

export function useFestivalTimetableView() {
  const route = useRoute()
  const router = useRouter()
  const kept = useCookie<string | null>(TIMETABLE_VIEW_COOKIE, { maxAge: KEEP_DAYS * DAY_SECONDS, sameSite: 'lax', path: '/' })
  const view = computed(() => timetableViewOf(route.query.view) ?? timetableViewOf(kept.value))
  /** Keeps the choice for the next day and the next visit; choosing neither goes back to the screen's width. */
  function choose(value: unknown) {
    const chosen = timetableViewOf(value)
    kept.value = chosen
    void router.replace({ query: { ...route.query, view: chosen ?? undefined } })
  }
  return { view, choose }
}
