// A list's search kept in the address as ?q=, with the open search box (SearchToggle's `open`) and
// a way to clear both, as a "nothing matches" state offers.
export function useSearchInAddress() {
  const search = useQueryParam<string>('q', { fallback: '' })
  const searching = ref(!!search.value)
  function clearSearch() {
    search.value = ''
    searching.value = false
  }
  return { search, searching, clearSearch }
}
