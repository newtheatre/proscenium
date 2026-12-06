// A list's search kept in the address as ?q=, with the open search box and a way to clear both.
export function useSearchInAddress() {
  const route = useRoute()
  const router = useRouter()
  const search = computed({
    get: () => typeof route.query.q === 'string' ? route.query.q : '',
    set: (q: string) => { void router.replace({ query: { ...route.query, q: q || undefined } }) },
  })
  const searching = ref(!!search.value)
  function clearSearch() {
    search.value = ''
    searching.value = false
  }
  return { search, searching, clearSearch }
}
