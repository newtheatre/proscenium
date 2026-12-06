// The words searched for live in the address (?q=), so back, refresh and a shared link keep them.
export function useReportSearch() {
  const route = useRoute()
  const router = useRouter()
  const search = computed({
    get: () => typeof route.query.q === 'string' ? route.query.q : '',
    set: (q: string) => void router.replace({ query: { ...route.query, q: q || undefined } }),
  })
  const searching = ref(!!search.value)
  return { search, searching }
}
