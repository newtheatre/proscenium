// Printing a page drawn in PrintSheet: when it was printed, and the browser's print, with the page
// titled for the file "Save as PDF" makes and the logo loaded first so the head never prints without it.
export function usePrint(title: MaybeRefOrGetter<string>) {
  const { data: brand } = useBrand()
  // Set once mounted, so the server and the browser draw the same page.
  const printedAt = ref(0)
  onMounted(() => { printedAt.value = Date.now() })

  async function print() {
    printedAt.value = Date.now()
    const before = document.title
    document.title = [toValue(title), brand.value?.name].filter(Boolean).join(' - ')
    await nextTick()
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('.print-sheet img')].map(i => i.decode().catch(() => undefined)))
    window.print()
    document.title = before
  }

  return { printedAt, print }
}
