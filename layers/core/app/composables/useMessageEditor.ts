// The message editor (C-31): the words being written, a preview from core's own renderer that follows
// the typing, and saving, publishing, going back to the shipped words and a test to the writer.
import { watchDebounced } from '@vueuse/core'
import type { TemplateView, Words } from '../../server/notifications/templates'

interface Preview { subject: string, html: string, text: string, inbox: string }
export interface EditedWords { subject: string, body: string, action: string }

const PREVIEW_AFTER_MS = 400 // not-policy: a pause in typing before the preview is redrawn

export function useMessageEditor(view: Ref<TemplateView | null | undefined>, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const of = (v: TemplateView | null | undefined): EditedWords => {
    const words: Words | undefined = v?.draft ?? v?.inUse ?? v?.shipped
    return { subject: words?.subject ?? '', body: words?.body ?? '', action: words?.action ?? '' }
  }
  const words = ref<EditedWords>(of(view.value))
  const last = ref<EditedWords>(of(view.value))
  watch(view, (v) => {
    words.value = of(v)
    last.value = of(v)
  })
  const dirty = computed(() => JSON.stringify(words.value) !== JSON.stringify(last.value))
  const preview = ref<Preview | null>(null)
  const busy = ref<'save' | 'publish' | 'test' | 'shipped' | 'discard' | null>(null)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const base = computed(() => `/api/core/messages/${view.value?.id}`)
  const body = () => ({ subject: words.value.subject, body: words.value.body, ...(words.value.action.trim() ? { action: words.value.action } : {}) })

  async function redraw() {
    if (!view.value || !words.value.subject.trim() || !words.value.body.trim()) return
    try { preview.value = await $api<Preview>(`${base.value}/preview` as '/api/core/messages/:type/preview', { method: 'POST', body: body() }) }
    catch { /* the last preview stays; saving will say what is wrong */ }
  }
  watchDebounced(words, redraw, { debounce: PREVIEW_AFTER_MS, deep: true })
  onMounted(redraw)

  async function run(kind: NonNullable<typeof busy.value>, call: () => Promise<unknown>, done?: string): Promise<boolean> {
    busy.value = kind
    refusal.value = null
    try {
      await call()
      if (done) toast.add({ title: done, color: 'success' })
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
    finally {
      busy.value = null
    }
  }

  async function save(): Promise<boolean> {
    const ok = await run('save', () => $api(`${base.value}/draft` as '/api/core/messages/:type/draft', { method: 'PUT', body: body() }))
    if (ok) {
      last.value = { ...words.value }
      await refresh()
    }
    return ok
  }
  async function publish() {
    if (dirty.value && !await save()) return
    if (await run('publish', () => $api(`${base.value}/publish` as '/api/core/messages/:type/publish', { method: 'POST', body: {} }), t('core.messages.published'))) await refresh()
  }
  async function revert() {
    if (await run('shipped', () => $api(`${base.value}/shipped` as '/api/core/messages/:type/shipped', { method: 'POST', body: {} }), t('core.messages.shipped-in-use'))) await refresh()
  }
  async function discard() {
    if (await run('discard', () => $api(`${base.value}/draft` as '/api/core/messages/:type/draft', { method: 'DELETE', body: {} }), t('core.messages.discarded'))) await refresh()
  }
  async function sendTest() {
    if (dirty.value && !await save()) return
    await run('test', () => $api(`${base.value}/test` as '/api/core/messages/:type/test', { method: 'POST', body: {} }), t('core.messages.test-sent'))
  }
  /** Puts `{{ name }}` where the cursor is in the body, or at its end. */
  function insert(name: string, at: { start: number, end: number } | null) {
    const token = `{{ ${name} }}`
    const text = words.value.body
    const [start, end] = at ? [at.start, at.end] : [text.length, text.length]
    words.value = { ...words.value, body: `${text.slice(0, start)}${token}${text.slice(end)}` }
  }
  /** Copies a past version's words into the editor, to save and publish again. */
  function load(version: { subject: string | null, body: string | null, action: string | null }) {
    words.value = { subject: version.subject ?? '', body: version.body ?? '', action: version.action ?? '' }
  }
  return { words, dirty, preview, busy, refusal, save, publish, revert, discard, sendTest, insert, load }
}
