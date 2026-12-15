// S2 while draft (COM-12, COM-13): the words being written, saved on demand, a preview from core's
// own renderer that follows the typing, and a test sent to the writer.
import { watchDebounced } from '@vueuse/core'
import type { CampaignView, NoticePreview } from '../../shared/views'

export interface NoticeWords { subject: string, preheader: string, body: string }

const PREVIEW_AFTER_MS = 400 // not-policy: a pause in typing before the preview is redrawn

export function useNoticeEditor(campaign: Ref<CampaignView | null>, saved: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const of = (c: CampaignView | null): NoticeWords => ({ subject: c?.subject ?? '', preheader: c?.preheader ?? '', body: c?.body ?? '' })
  const words = ref<NoticeWords>(of(campaign.value))
  const last = ref<NoticeWords>(of(campaign.value))
  const dirty = computed(() => JSON.stringify(words.value) !== JSON.stringify(last.value))
  const preview = ref<NoticePreview | null>(null)
  const saving = ref(false)
  const testing = ref(false)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  async function redraw() {
    try { preview.value = await $api<NoticePreview>('/api/communications/campaigns/preview', { method: 'POST', body: { ...words.value, campaignId: campaign.value?.id ?? null } }) }
    catch { /* the last preview stays; saving will say what is wrong */ }
  }
  watchDebounced(words, redraw, { debounce: PREVIEW_AFTER_MS, deep: true })
  onMounted(redraw)

  async function save(): Promise<boolean> {
    if (!campaign.value) return false
    saving.value = true
    refusal.value = null
    try {
      await $api(`/api/communications/campaigns/${campaign.value.id}`, { method: 'PATCH', body: { subject: words.value.subject || null, preheader: words.value.preheader || null, body: words.value.body || null } })
      last.value = { ...words.value }
      await saved()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
    finally {
      saving.value = false
    }
  }

  async function sendTest() {
    if (!campaign.value || (dirty.value && !await save())) return
    testing.value = true
    try {
      await $api(`/api/communications/campaigns/${campaign.value.id}/test`, { method: 'POST', body: {} })
      toast.add({ title: t('communications.editor.test-sent'), color: 'success' })
    }
    catch (e) {
      toast.add({ title: toRefusal(e).reason, color: 'error' })
    }
    finally {
      testing.value = false
    }
  }

  /** An image block goes at the end of the message, a paragraph of its own; the writer can move the line. */
  function addImage(line: string) {
    const body = words.value.body.trimEnd()
    words.value = { ...words.value, body: body ? `${body}\n\n${line}\n` : `${line}\n` }
  }
  return { words, dirty, preview, saving, testing, refusal, save, sendTest, addImage }
}
