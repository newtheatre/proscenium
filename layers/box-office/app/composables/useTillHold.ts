// Selling from a staff hold at the till (BO-36): the hold named by `?hold=` on the till's address,
// sent from a performance's holds, or by a sale the till hands back after a reload.
export interface TillHold { holdId: string, performanceId: string, bandId: string, band: string, label: string | null, held: number }

export function useTillHold() {
  const route = useRoute()
  const router = useRouter()
  const { $api } = useNuxtApp()
  const hold = ref<TillHold | null>(null)

  async function loadHold(id: string): Promise<void> {
    hold.value = await $api<TillHold>(`/api/box-office/desk/holds/${encodeURIComponent(id)}`).catch(() => null)
  }
  function dropHold(): void {
    hold.value = null
    if (route.query.hold === undefined) return
    const { hold: _, ...query } = route.query
    void router.replace({ query })
  }
  /** The places a sale may take in a part of the house besides those free: the hold's, there. */
  const heldIn = (bandId: string) => (hold.value?.bandId === bandId ? hold.value.held : 0)

  onMounted(() => {
    const asked = route.query.hold
    if (typeof asked === 'string' && asked) void loadHold(asked)
  })
  return { hold, loadHold, dropHold, heldIn }
}
