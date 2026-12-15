// A list's filter or search words kept in the address (design-judgment 4), so back, refresh and a
// shared link keep them. The value meaning "no filter" leaves the address without the key.
export function useListFilterInAddress(key: string, none: string) {
  const route = useRoute()
  const router = useRouter()
  return computed({
    get: () => {
      const value = route.query[key]
      return typeof value === 'string' ? value : none
    },
    set: (v: string) => void router.replace({ query: { ...route.query, [key]: v === none ? undefined : v } }),
  })
}
