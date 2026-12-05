// The rooms a call or a schedule may name, from Room bookings, and a room's name from its id.
export async function useUsualRooms() {
  const { data } = await useAPI<{ bookables: { id: string, name: string, venueName: string | null }[] }>('/api/spaces/bookings/options', { key: 'spaces:book-options' })
  const items = computed(() => (data.value?.bookables ?? []).map(b => ({ value: b.id, label: b.venueName ? `${b.name}, ${b.venueName}` : b.name })))
  const nameOf = (id: string | null) => items.value.find(i => i.value === id)?.label ?? null
  return { items, nameOf }
}
