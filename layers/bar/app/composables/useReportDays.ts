// The days a bar report covers, kept in the address; none chosen means the server's default, which
// its answer names, so the picker shows that until someone picks.
export function useReportDays(answer: () => { from: string, to: string } | null | undefined) {
  const route = useRoute()
  const router = useRouter()
  const chosen = (key: string) => (route.query[key] as string | undefined) || undefined
  const range = computed({
    get: () => ({ start: chosen('from') ?? answer()?.from ?? '', end: chosen('to') ?? answer()?.to ?? '' }),
    set: (v: { start: string, end: string }) => v.start && v.end && void router.replace({ query: { ...route.query, from: v.start, to: v.end } }),
  })
  return { chosen, range }
}
