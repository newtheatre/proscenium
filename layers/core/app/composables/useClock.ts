// The time now for a countdown or a "starts in" line, safe to render on the server: null there and
// until the screen is mounted, so the first draw in the browser matches the server's, then ticking.
export function useClock(everyMs = 60_000): Readonly<Ref<number | null>> { // not-policy: a minute, the default tick
  const now = ref<number | null>(null)
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    now.value = Date.now()
    timer = setInterval(() => { now.value = Date.now() }, everyMs)
  })
  onBeforeUnmount(() => clearInterval(timer))
  return readonly(now)
}
