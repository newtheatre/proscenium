// What the bar till shows of its menu (till proposal, 17 November 2026): category chips over
// everything, folders to open with the outlet's favourites in front, or a list of categories down the side.
import type { BarTillCatalogue, Menu, Section, Tile } from './useBarTillCatalogue'

// Chips and the side list: which category is in view. Folders: the folder opened, and one inside it.
// The outlet's favourites come first in every layout, and are what the till opens on.
function useBarTillPlace(menu: Ref<Menu | null>, catalogue: BarTillCatalogue) {
  const { tops, subsOf } = catalogue
  const layout = computed(() => menu.value?.tillLayout ?? 'chips')
  const category = ref<string>('all')
  const path = ref<string[]>([])
  watch(menu, () => {
    category.value = menu.value?.favourites?.length ? 'favourites' : 'all'
    path.value = []
  })
  const current = computed(() => (category.value === 'favourites' ? null : tops.value.find(c => c.id === (layout.value === 'rail' && category.value === 'all' ? tops.value[0]?.id : category.value)) ?? null))
  const folder = computed(() => tops.value.find(c => c.id === path.value[0]) ?? null)
  const subFolder = computed(() => (folder.value ? subsOf(folder.value).find(s => s.id === path.value[1]) ?? null : null))
  return { layout, category, path, current, folder, subFolder }
}

export function useBarTillView(menu: Ref<Menu | null>, catalogue: BarTillCatalogue) {
  const { t } = useT()
  const { cats, tops, tiles, subsOf, colourOf, productsIn, sectionsOf, groupsOf, favourites } = catalogue
  const place = useBarTillPlace(menu, catalogue)
  const { layout, category, path, current, folder, subFolder } = place
  // A search over every product, its sizes and what can be picked on it, whatever is in view.
  const query = ref('')
  const searching = ref(false)
  const q = computed(() => query.value.trim().toLowerCase())
  const matches = (tile: Tile) => [tile.name, ...tile.items.flatMap(i => [i.variant, ...groupsOf(i).flatMap(g => g.options.map(o => o.label))])].some(text => text.toLowerCase().includes(q.value))
  const found = computed(() => (q.value ? cats.value.flatMap(c => tiles(c)).filter(matches) : []))
  const favouritesSection = computed<Section[]>(() => (favourites.value.length ? [{ id: 'favourites', heading: t('bar.desk.favourites'), colour: null, tiles: favourites.value }] : []))
  const sections = computed<Section[]>(() => {
    if (q.value) return found.value.length ? [{ id: 'search', heading: t('bar.desk.search.results', { count: found.value.length }), colour: null, tiles: found.value }] : []
    if (layout.value !== 'folders' && category.value === 'favourites') return favouritesSection.value
    if (layout.value === 'folders') {
      if (subFolder.value) return [{ id: subFolder.value.id, heading: null, colour: colourOf(subFolder.value), tiles: tiles(subFolder.value) }]
      if (folder.value) return folder.value.items.length ? [{ id: folder.value.id, heading: null, colour: colourOf(folder.value), tiles: tiles(folder.value) }] : []
      return favouritesSection.value
    }
    if (current.value) return sectionsOf(current.value, false)
    return tops.value.flatMap(c => sectionsOf(c, tops.value.length > 1))
  })
  /** The folders to open from where the seller is: categories at the front, sub-categories inside one. */
  const folders = computed(() => {
    if (layout.value !== 'folders' || subFolder.value || q.value) return []
    if (folder.value) return subsOf(folder.value).map(s => ({ id: s.id, name: s.name, colour: colourOf(s), count: tiles(s).length, open: () => { path.value = [folder.value!.id, s.id] } }))
    return tops.value.map(c => ({ id: c.id, name: c.name, colour: colourOf(c), count: productsIn(c), open: () => { path.value = [c.id] } }))
  })
  return { ...place, query, searching, q, found, sections, folders }
}

export type BarTillView = ReturnType<typeof useBarTillView>
