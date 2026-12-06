<!-- A loaded form as the person answering it sees it (FB-302, FB-303): one page at a time, or only why
     it cannot be answered. Someone signed in has their answers kept as they go and finds them on any
     device; someone signed out has them kept on this device for a week, unless the form asks for
     something too private to leave on a device. -->
<script setup lang="ts">
import type { Answers, Definition, ShownMarking } from '../../shared/engine'
import { questionsOf } from '../../shared/engine'
import { newResponseId } from '../../shared/response-id'

export interface FormsOpen {
  formId: string
  slug: string
  title: string
  anonymous: boolean
  signedIn: boolean
  opensAt: number | null
  closesAt: number | null
  state: 'open' | 'paused' | 'not-yet' | 'closed' | 'full' | 'sign-in' | 'answered'
  reason?: string
  remedy?: string
  definition: Definition | null
  today: string | null
  /** Signed out on a form that records who answers: asked for their address by the form's respondent item. */
  guest: boolean
  draft: { responseId: string, answers: Answers, pageId: string | null } | null
  about: { slot: string, label: string, name: string | null } | null
}
interface Kept { responseId: string, answers: Answers, pageId: string | null, at: number }

const props = defineProps<{ form: FormsOpen, slug: string, place: string, refresh: () => Promise<void> }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const route = useRoute()
const slug = computed(() => props.slug)
const place = computed(() => props.place)
const at = computed(() => place.value ? `?place=${encodeURIComponent(place.value)}` : '')
provide('forms:answering', slug)

const responseId = ref(props.form.draft?.responseId ?? newResponseId())
// File answers are uploaded into this response as they are chosen.
provideFormsUploads(slug, responseId, place)
const answers = ref<Answers>(props.form.draft?.answers ?? {})
const pageId = ref<string | null>(props.form.draft?.pageId ?? null)
const challenge = ref('')
const failure = ref<ReturnType<typeof toRefusal> | null>(null)
const reference = ref('')
const marking = ref<ShownMarking | null>(null)

// ---- keeping answers ----
const KEEP_FOR = 7 * 86_400_000 // not-policy: the interface specification's limit for a draft kept on a device
const storageKey = computed(() => `forms:answers:${slug.value}${place.value ? `:${place.value}` : ''}`)
const hasSpecial = computed(() => props.form.definition ? questionsOf(props.form.definition).some(({ question }) => question.dataClass === 'special') : false)
/** Where answers so far are kept: with the account, on this device, or nowhere. */
const keeping = computed(() => props.form.state !== 'open' ? 'none' : props.form.signedIn && !props.form.anonymous ? 'account' : hasSpecial.value ? 'none' : 'device')
const saved = ref<'idle' | 'saving' | 'saved' | 'failed'>('idle')

onMounted(() => {
  if (keeping.value !== 'device') return
  try {
    const kept = JSON.parse(localStorage.getItem(storageKey.value) ?? 'null') as Kept | null
    if (!kept || Date.now() - kept.at > KEEP_FOR) return localStorage.removeItem(storageKey.value)
    responseId.value = kept.responseId
    answers.value = kept.answers
    pageId.value = kept.pageId
  }
  catch {
    // Storage is off or what it holds is not ours: start afresh.
  }
})

let timer: ReturnType<typeof setTimeout> | undefined
async function keep() {
  if (reference.value) return
  if (keeping.value === 'device') {
    try {
      localStorage.setItem(storageKey.value, JSON.stringify({ responseId: responseId.value, answers: answers.value, pageId: pageId.value, at: Date.now() } satisfies Kept))
    }
    catch {
      // Storage is full or off: the answers stay on the page.
    }
    return
  }
  if (keeping.value !== 'account') return
  saved.value = 'saving'
  try {
    const kept = await $api<{ responseId: string }>(`/api/forms/open/${encodeURIComponent(slug.value)}/draft${at.value}` as string, { method: 'PUT', body: { responseId: responseId.value, answers: answers.value, pageId: pageId.value } })
    responseId.value = kept.responseId
    saved.value = 'saved'
  }
  catch {
    saved.value = 'failed'
  }
}
watch([answers, pageId], () => {
  clearTimeout(timer)
  timer = setTimeout(keep, 1200) // not-policy: a pause in typing
}, { deep: true })
onBeforeUnmount(() => clearTimeout(timer))

// ---- sending ----
async function send(kept: Answers): Promise<boolean> {
  failure.value = null
  clearTimeout(timer)
  try {
    const sent = await $api<{ reference: string, marking: ShownMarking | null }>(`/api/forms/open/${encodeURIComponent(slug.value)}/responses${at.value}` as string, {
      method: 'POST',
      body: { responseId: responseId.value, answers: kept },
      headers: challenge.value ? { 'cf-turnstile-response': challenge.value } : {},
    })
    reference.value = sent.reference
    marking.value = sent.marking
    try {
      localStorage.removeItem(storageKey.value)
    }
    catch {
      // Nothing was kept.
    }
    return true
  }
  catch (e) {
    const refusal = toRefusal(e)
    failure.value = refusal
    // The form closed or filled while they were answering: show the page as it now stands.
    if (refusal.code.startsWith('forms.link.')) await props.refresh()
    return false
  }
}
</script>

<template>
  <EmptyState
    v-if="form.state !== 'open'"
    :icon="form.state === 'sign-in' ? 'i-lucide-log-in' : form.state === 'answered' ? 'i-lucide-circle-check' : 'i-lucide-clock'"
    :title="t(`forms.screens.answer.shut.${form.state}`)"
    :description="form.state === 'not-yet' && form.opensAt ? t('forms.screens.answer.opens', { when: dateTime(form.opensAt) }) : t(`forms.screens.answer.remedy.${form.state}`)"
  >
    <template #actions>
      <UButton
        v-if="form.state === 'sign-in'"
        :label="t('forms.screens.answer.sign-in')"
        :to="`/sign-in?next=${encodeURIComponent(route.fullPath)}`"
        external
      />
      <UButton
        v-else-if="form.state === 'answered'"
        :label="t('forms.navigation.mine.label')"
        to="/account/forms"
        color="neutral"
        variant="subtle"
      />
    </template>
  </EmptyState>

  <div
    v-else-if="form.definition"
    class="space-y-6"
  >
    <p
      v-if="!reference"
      class="text-sm text-muted"
      aria-live="polite"
    >
      <template v-if="keeping === 'account'">
        {{ saved === 'failed' ? t('forms.screens.answer.keep.failed') : saved === 'saved' ? t('forms.screens.answer.keep.saved') : t('forms.screens.answer.keep.account') }}
      </template>
      <template v-else-if="keeping === 'device'">
        {{ t('forms.screens.answer.keep.device') }}
      </template>
      <template v-else>
        {{ form.anonymous ? t('forms.screens.answer.keep.anonymous') : t('forms.screens.answer.keep.none') }}
      </template>
      <template v-if="form.closesAt">
        {{ ` ${t('forms.screens.answer.closes', { when: dateTime(form.closesAt) })}` }}
      </template>
    </p>
    <RefusalNotice :refusal="failure" />
    <FormsFill
      v-model="answers"
      :definition="form.definition"
      :context="{ today: form.today ?? '', guest: form.guest }"
      :send="send"
      :start="pageId"
      @page="pageId = $event"
    >
      <template #ended="{ ending }">
        <FormsMarkingResult
          v-if="reference && marking && (ending === 'sent' || ending.submits)"
          :marking="marking"
        />
        <p
          v-if="reference && (ending === 'sent' || ending.submits)"
          class="text-muted"
        >
          {{ t('forms.screens.answer.reference', { reference }) }}
        </p>
        <UButton
          v-if="reference && form.signedIn && !form.anonymous"
          :label="t('forms.navigation.mine.label')"
          to="/account/forms"
          color="neutral"
          variant="subtle"
        />
      </template>
    </FormsFill>
    <TurnstileCheck
      v-if="!reference"
      @token="challenge = $event"
    />
  </div>
</template>
