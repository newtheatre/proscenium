// One value kept in the address (?key=), so back, refresh and a shared link keep it. The fallback
// leaves the key out of the address, and a value the page does not allow reads as the fallback.
import type { WritableComputedRef } from 'vue'

export function useQueryParam<T extends string>(key: string, options: { fallback: T, allowed?: readonly T[] }): WritableComputedRef<T> {
  const route = useRoute()
  const router = useRouter()
  return computed({
    get: () => {
      const value = route.query[key]
      return typeof value === 'string' && (!options.allowed || options.allowed.includes(value as T)) ? value as T : options.fallback
    },
    set: (value: T) => { void router.replace({ query: { ...route.query, [key]: value === options.fallback ? undefined : value } }) },
  })
}
