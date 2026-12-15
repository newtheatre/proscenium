// A console list's search kept in the address (?q=), over rows the page already holds: a row matches
// when any of its words holds what was typed, in any case.
export function useFundraisingSearch() {
  const { search, searching, clearSearch } = useSearchInAddress()
  const words = computed(() => search.value.trim().toLowerCase())
  const matches = (...fields: (string | null | undefined)[]) => !words.value || fields.some(f => f?.toLowerCase().includes(words.value))
  return { search, searching, clearSearch, words, matches }
}
