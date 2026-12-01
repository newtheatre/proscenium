// Printing a page drawn in PrintSheet: when it was printed, the browser's print (titled for the file
// "Save as PDF" makes, the logo loaded first), and Download PDF where the site has Browser Run.
import { pdfFileName } from '../../shared/print-file'

export function usePrint(title: MaybeRefOrGetter<string>) {
  const { t } = useT()
  const toast = useToast()
  const route = useRoute()
  const { $api } = useNuxtApp()
  const { data: brand } = useBrand()
  const { data: can } = useAPI<{ pdf: boolean }>('/api/core/print', { key: 'core:print', default: () => ({ pdf: false }) })
  // Set once mounted, so the server and the browser draw the same page.
  const printedAt = ref(0)
  onMounted(() => { printedAt.value = Date.now() })
  const fileTitle = () => [toValue(title), brand.value?.name].filter(Boolean).join(' - ')

  async function print() {
    printedAt.value = Date.now()
    const before = document.title
    document.title = fileTitle()
    await nextTick()
    await Promise.all([...document.querySelectorAll<HTMLImageElement>('.print-sheet img')].map(i => i.decode().catch(() => undefined)))
    window.print()
    document.title = before
  }

  const downloading = ref(false)
  async function download() {
    downloading.value = true
    try {
      const pdf = await $api<Blob>('/api/core/print/pdf', { method: 'POST', body: { path: route.fullPath, title: fileTitle() }, responseType: 'blob' })
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(pdf), download: pdfFileName(fileTitle()) })
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000) // not-policy: long enough for the download to start
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: t('core.print.download-failed'), description: refusal.reason, color: 'error' })
    }
    finally {
      downloading.value = false
    }
  }

  const canDownload = computed(() => !!can.value?.pdf)
  /** Print, and Download PDF where the site can make one, for a page's actions. */
  const actions = computed(() => [
    { label: t('core.print.print'), icon: 'i-lucide-printer', onSelect: print },
    ...(canDownload.value ? [{ label: t('core.print.download'), icon: 'i-lucide-file-down', lesser: true, loading: downloading.value, onSelect: download }] : []),
  ])

  return { printedAt, print, download, downloading, canDownload, actions }
}
