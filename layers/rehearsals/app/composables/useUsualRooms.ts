// The rooms a call or a schedule may name, from Room bookings, and a room's name from its id.
// A space's name already carries its venue (Room bookings' placeOf), so it is not added again.
export async function useUsualRooms() {
  const { data } = await useAPI<{ bookables: { id: string, name: string }[] }>('/api/spaces/bookings/options', { key: 'spaces:book-options' })
  const items = computed(() => (data.value?.bookables ?? []).map(b => ({ value: b.id, label: b.name })))
  const nameOf = (id: string | null) => items.value.find(i => i.value === id)?.label ?? null
  return { items, nameOf }
}
