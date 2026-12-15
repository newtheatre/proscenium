// The Forms list filed by area (part 17): which view is open (?area=, kept in the address so reload
// and Back keep it), the tabs with their counts, and what the list shows. A search (?q=) looks through
// every area whatever view is open, and groups what it finds by area, as All does.
import { FORMS_ALL, FORMS_STANDALONE, formsCount, formsGroups, formsInView, formsMatching, formsViews, type FormsFiled, type FormsGroup } from '../utils/forms-areas'
import { formsPlaceName } from '../utils/forms-terms'

export function useFormsList<F extends FormsFiled>(forms: Ref<F[] | undefined>) {
  const { t } = useT()
  const { nameOf } = useModuleWords()
  const route = useRoute()
  const router = useRouter()
  const { search, searching, clearSearch } = useSearchInAddress()

  const all = computed(() => forms.value ?? [])
  const views = computed(() => formsViews(all.value, nameOf))
  const nameOfView = (id: string) => id === FORMS_STANDALONE ? t('forms.screens.list.standalone') : id === FORMS_ALL ? t('forms.screens.list.all') : nameOf(id)
  const tabs = computed(() => views.value.map(id => ({ value: id, label: nameOfView(id), badge: formsCount(all.value, id) || undefined })))
  // With no tabs (every form in one area) the list is the whole register. Unaddressed, the first view opens: stand-alone when there are any.
  const first = computed(() => views.value[0] ?? FORMS_ALL)
  const view = computed<string>({
    get: () => {
      const asked = route.query.area
      return typeof asked === 'string' && views.value.includes(asked) ? asked : first.value
    },
    set: (id) => { void router.replace({ query: { ...route.query, area: id === first.value ? undefined : id } }) },
  })

  const words = computed(() => search.value.trim())
  const placesOf = (f: F) => f.uses.map(u => `${formsPlaceName(u, t)} ${nameOf(u.module)}`).join(' ')
  const found = computed(() => words.value ? formsMatching(all.value, words.value, placesOf) : all.value.filter(f => formsInView(f, view.value)))
  const current = computed(() => found.value.filter(f => f.status !== 'archived'))
  const archived = computed(() => found.value.filter(f => f.status === 'archived'))
  // Where a form might be in any area (a search, or All with tabs), the list is grouped so each form says where it lives.
  const grouped = computed(() => !!views.value.length && (!!words.value || view.value === FORMS_ALL))
  const groups = computed<FormsGroup<F>[]>(() => grouped.value ? formsGroups(current.value, views.value) : current.value.length ? [{ id: view.value, forms: current.value }] : [])
  // A list's name: its area's, or Forms where there are no tabs and the list is everything.
  const listName = (id: string) => views.value.length ? nameOfView(id) : t('forms.navigation.forms.label')

  // Changing the view or the search changes only the query, so the route announcer says nothing: the count is said here.
  const { polite } = useAnnouncer()
  const said = computed(() => words.value
    ? t('forms.screens.list.found', { count: current.value.length })
    : `${nameOfView(view.value)}. ${t('forms.screens.list.count', { count: current.value.length })}`)
  watch(said, now => polite(now))

  return { tabs, view, nameOfView, listName, search, searching, clearSearch, words, grouped, groups, archived, current }
}
