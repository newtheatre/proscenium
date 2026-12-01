// Moving a location by dragging it in the stores tree (INV-07): where it lands comes from dropInto,
// and the move is the same change as choosing what it is inside on its form (I5).
import { LOCATION_DEPTH, type Location } from '../../shared/setup'
import { dropInto } from '../utils/location-tree'

interface DragEnd { canceled: boolean, operation: { source: { id: unknown } | null, target: { id: unknown } | null } }

export function useLocationMoves(locations: () => Location[], moved: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const dragging = ref(false)

  async function move(location: Location, parentId: string | null) {
    const place = locations().find(l => l.id === parentId)?.name
    try {
      await $api(`/api/inventory/locations/${location.id}`, { method: 'PUT', body: { name: location.name, parentId, venueId: location.venueId, spaceId: location.spaceId } })
      toast.add({ title: place ? t('inventory.locations.moved', { name: location.name, place }) : t('inventory.locations.moved-top', { name: location.name }), color: 'success' })
      await moved()
    }
    catch (e) {
      toast.add({ title: t('inventory.locations.not-moved', { name: location.name }), description: toRefusal(e).reason, color: 'error' })
    }
  }

  async function onEnd(event: DragEnd) {
    dragging.value = false
    const id = String(event.operation.source?.id ?? '')
    const target = String(event.operation.target?.id ?? '')
    const location = locations().find(l => l.id === id)
    if (event.canceled || !location || !target.startsWith('into:')) return
    const into = target === 'into:top' ? null : target.slice(5) // not-policy: the length of "into:"
    const drop = dropInto(locations().filter(l => l.state === 'active'), id, into)
    if ('parentId' in drop) return move(location, drop.parentId)
    if (drop.refused !== 'unchanged' && into !== id) toast.add({ title: t(`inventory.locations.drop.${drop.refused}`, { name: location.name, depth: LOCATION_DEPTH }), color: 'warning' })
  }

  return { dragging, onStart: () => { dragging.value = true }, onEnd, move }
}
