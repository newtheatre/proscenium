// A paper form's scan (FR-24): sent before the form is entered, then looked at until core's check
// passes. The same file chosen again is not sent twice, so a form refused for another reason keeps it.

interface Scan { fileId: string, declarationId: string }
interface Checked { state: 'pending' | 'ready' | 'rejected' | 'deleted', rejectedReason?: string | null }

const WAIT_MS = 1500 // not-policy: how soon to look at a file being checked
const LOOKS = 40 // not-policy: about a minute of checking before giving up

export function useDeclarationScan() {
  const { $api } = useNuxtApp()
  const { t } = useT()
  let sent: { file: File, scan: Scan } | null = null

  async function checked(fileId: string): Promise<Checked> {
    for (let look = 0; look < LOOKS; look++) {
      const file = await $api<Checked>(`/api/core/files/${encodeURIComponent(fileId)}`)
      if (file.state !== 'pending') return file
      await new Promise(resolve => setTimeout(resolve, WAIT_MS))
    }
    throw new Error(t('fundraising.declaration.scan-checking'))
  }

  /** The scan to enter the form with; a file core refuses throws its reason. */
  async function scanOf(file: File): Promise<Scan> {
    if (sent?.file === file) return sent.scan
    const scan = await $api<Scan>('/api/fundraising/declarations/scans', { method: 'POST', query: { name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
    const result = await checked(scan.fileId)
    if (result.state !== 'ready') throw new Error(result.rejectedReason || t('fundraising.declaration.scan-refused'))
    sent = { file, scan }
    return scan
  }
  return { scanOf, forget: () => (sent = null) }
}
