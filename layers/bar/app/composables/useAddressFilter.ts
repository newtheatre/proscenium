// A list's filter kept in the address: `ALL_VALUES` while the address does not name one.
export const ALL_VALUES = 'all'

export function useAddressFilter() {
  const route = useRoute()
  const router = useRouter()
  return (key: string) => computed({
    get: () => (route.query[key] as string | undefined) ?? ALL_VALUES,
    set: (v: string) => void router.replace({ query: { ...route.query, [key]: v === ALL_VALUES ? undefined : v } }),
  })
}
