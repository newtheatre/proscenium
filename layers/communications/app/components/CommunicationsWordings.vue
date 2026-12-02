<!-- A list's consent wording (COM-02, S7): the sentence shown now in each language, every earlier
     version with its date, and a new version. A version is never edited, because consent records name it. -->
<script setup lang="ts">
import type { ListPage, Wording } from '../../shared/views'

const props = defineProps<{ page: ListPage }>()
const emit = defineEmits<{ published: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const dates = useDates()

// Newest first within each language, as the server sends them.
const byLocale = computed(() => {
  const out = new Map<string, Wording[]>()
  for (const w of props.page.wordings) out.set(w.locale, [...(out.get(w.locale) ?? []), w])
  return [...out.entries()].map(([locale, versions]) => ({ locale, current: versions[0]!, earlier: versions.slice(1) }))
})
// The language is asked for only where a wording may be in more than one; each is named in the site's language.
const { language } = useDates()
const languageName = (code: string) => new Intl.DisplayNames([language.value], { type: 'language', fallback: 'code' }).of(code) ?? code
const languages = computed(() => props.page.languages.map(code => ({ value: code, label: languageName(code) })))
const form = ref({ locale: props.page.languages[0] ?? language.value, text: '' })
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let idempotency = crypto.randomUUID()

async function publish() {
  refusal.value = null
  try {
    await $api(`/api/communications/lists/${props.page.list.id}/wordings` as string, { method: 'POST', headers: { 'idempotency-key': idempotency }, body: { locale: form.value.locale, text: form.value.text } })
    toast.add({ title: t('communications.wordings.published'), color: 'success' })
    form.value.text = ''
    idempotency = crypto.randomUUID()
    emit('published')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <div class="space-y-6">
    <EmptyState
      v-if="!byLocale.length"
      icon="i-lucide-quote"
      :title="t('communications.wordings.empty')"
      :description="page.list.basis === 'consent' ? t('communications.wordings.empty-consent') : t('communications.wordings.empty-help')"
    />
    <PageSection
      v-for="w in byLocale"
      :key="w.locale"
      :title="t('communications.wordings.locale', { locale: languageName(w.locale) })"
    >
      <blockquote class="border-l-2 border-default pl-3">
        {{ w.current.text }}
      </blockquote>
      <p class="mt-1 text-sm text-muted">
        {{ t('communications.wordings.version', { version: w.current.version, date: dates.day(w.current.createdAt) }) }}
      </p>
      <CollapsibleDivider
        v-if="w.earlier.length"
        :label="t('communications.wordings.earlier')"
        :count="w.earlier.length"
      >
        <ul class="space-y-3">
          <li
            v-for="e in w.earlier"
            :key="e.id"
          >
            <p class="text-muted">
              {{ e.text }}
            </p>
            <p class="text-sm text-dimmed">
              {{ t('communications.wordings.version', { version: e.version, date: dates.day(e.createdAt) }) }}
            </p>
          </li>
        </ul>
      </CollapsibleDivider>
    </PageSection>
    <PageSection
      v-if="page.canManage"
      :title="t('communications.wordings.new')"
      :description="t('communications.wordings.new-help')"
    >
      <UForm
        ref="formEl"
        :state="form"
        :validate="() => needs({ text: form.text, locale: form.locale })"
        class="max-w-xl space-y-4"
        novalidate
        @submit="publish"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="text"
          :label="t('communications.wordings.text')"
          :help="t('communications.wordings.text-help')"
          required
        >
          <UTextarea
            v-model="form.text"
            :rows="3"
            maxlength="400"
          />
        </UFormField>
        <UFormField
          v-if="languages.length > 1"
          name="locale"
          :label="t('communications.wordings.language')"
          :help="t('communications.wordings.language-help')"
          required
        >
          <USelect
            v-model="form.locale"
            :items="languages"
          />
        </UFormField>
        <UButton
          type="submit"
          :loading="formEl?.loading"
          :label="t('communications.wordings.publish')"
        />
      </UForm>
    </PageSection>
  </div>
</template>
