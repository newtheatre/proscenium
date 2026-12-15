<!-- One of the person's own responses (FB-304): everything they answered, as they answered it, and
     where it is now in the form's own words for them. While it is back with them for changes
     (FB-404) they change their answers here and send them again; what they sent before stays as
     it was for the theatre to compare. -->
<script setup lang="ts">
import type { Answers, Definition, ShownMarking } from '../../../../shared/engine'
import type { ShownAnswer } from '../../../components/FormsAnswers.vue'

interface Own {
  response: { id: string, reference: string, submittedAt: number }
  form: { title: string, slug: string }
  definition: Definition
  answers: ShownAnswer[]
  calculated?: Record<string, string | number | null> | null
  values: Answers | null
  progress: { status: string, kind: string, note: string | null, canChange: boolean } | null
  history: { at: number, status: string, kind: string }[]
  marking: ShownMarking | null
  rights: { canEdit: boolean, canWithdraw: boolean }
  today: string
}
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const toast = useToast()
const route = useRoute()
// Back where the person came from in their account (My entries, say), else to My forms.
const back = computed(() => {
  const to = typeof route.query.back === 'string' ? route.query.back : ''
  return to.startsWith('/account/') && !to.startsWith('/account/forms') ? to : null
})
const { data, status, error, refresh } = await useAPI<Own>(() => `/api/forms/mine/${encodeURIComponent(String(route.params.id))}`, { key: `forms:mine:${route.params.id}` })
// Read only inside the boundary, which draws nothing of the response until it has loaded.
const own = computed(() => data.value!)
provide('forms:answering', computed(() => own.value.form.slug))
// Files added while making changes go into the same response.
provideFormsUploads(computed(() => own.value.form.slug), computed(() => own.value.response.id))

const changing = ref(false)
const answers = ref<Answers>({})
const failure = ref<ReturnType<typeof toRefusal> | null>(null)
function start() {
  answers.value = JSON.parse(JSON.stringify(own.value.values ?? {})) as Answers
  failure.value = null
  changing.value = true
}
async function send(kept: Answers): Promise<boolean> {
  failure.value = null
  try {
    await $api(`/api/forms/mine/${encodeURIComponent(own.value.response.id)}` as string, { method: 'PUT', body: { answers: kept } })
  }
  catch (e) {
    failure.value = toRefusal(e)
    return false
  }
  toast.add({ title: t('forms.screens.mine.changes-sent'), color: 'success' })
  changing.value = false
  await refresh()
  return false
}
// Taking it back, where the form allows it: asked twice, because it cannot be undone.
const withdrawing = ref(false)
const withdrawFailure = ref<ReturnType<typeof toRefusal> | null>(null)
async function withdraw() {
  withdrawFailure.value = null
  try {
    await $api(`/api/forms/mine/${encodeURIComponent(own.value.response.id)}/withdraw` as string, { method: 'POST', body: {} })
  }
  catch (e) {
    withdrawFailure.value = toRefusal(e)
    return
  }
  toast.add({ title: t('forms.screens.mine.withdrawn', { reference: own.value.response.reference }), color: 'success' })
  await navigateTo('/account/forms')
}
</script>

<template>
  <PageFrame
    :title="data?.form.title ?? t('forms.screens.mine.response-title')"
    :description="data ? t('forms.screens.mine.sent-on', { when: dateTime(data.response.submittedAt), reference: data.response.reference }) : undefined"
    :trail="[{ label: t('forms.navigation.mine.label'), to: '/account/forms' }]"
    width="reading"
  >
    <template
      v-if="data?.progress"
      #status
    >
      <StatusBadge
        :tone="formsStageTone(data.progress.kind)"
        :label="data.progress.status"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-6">
        <UAlert
          v-if="own.progress?.canChange && !changing"
          color="warning"
          variant="subtle"
          icon="i-lucide-undo-2"
          :title="t('forms.screens.mine.returned')"
          :description="own.progress.note || t('forms.screens.mine.returned-help')"
          :actions="[{ label: t('forms.screens.mine.change'), color: 'neutral', variant: 'solid', onClick: start }]"
        />
        <UAlert
          v-else-if="own.progress?.note && !changing"
          color="neutral"
          variant="subtle"
          icon="i-lucide-message-square"
          :title="t('forms.screens.mine.note')"
          :description="own.progress.note"
        />
        <template v-if="changing">
          <UAlert
            v-if="own.progress?.note"
            color="neutral"
            variant="subtle"
            icon="i-lucide-message-square"
            :title="t('forms.screens.mine.note')"
            :description="own.progress.note"
          />
          <RefusalNotice :refusal="failure" />
          <FormsFill
            v-model="answers"
            :definition="own.definition"
            :context="{ today: own.today }"
            :send="send"
            :send-label="t('forms.screens.mine.send-changes')"
          />
          <UButton
            :label="t('forms.screens.mine.keep')"
            color="neutral"
            variant="ghost"
            @click="changing = false"
          />
        </template>
        <template v-else>
          <section
            v-if="own.history.length > 1"
            class="space-y-2"
          >
            <h2 class="text-sm font-medium text-muted">
              {{ t('forms.screens.mine.history') }}
            </h2>
            <ol class="space-y-1.5">
              <li
                v-for="(h, i) in own.history"
                :key="i"
                class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
              >
                <StatusBadge
                  :tone="formsStageTone(h.kind)"
                  :label="h.status"
                />
                <span class="text-muted">{{ dateTime(h.at) }}</span>
              </li>
            </ol>
          </section>
          <FormsMarkingResult
            v-if="own.marking"
            :marking="own.marking"
          />
          <FormsAnswers
            :definition="own.definition"
            :answers="own.answers"
            :calculated="own.calculated"
            placed-only
          />
          <div class="flex flex-wrap gap-2">
            <UButton
              :label="back ? t('forms.screens.mine.back-there') : t('forms.screens.mine.back')"
              icon="i-lucide-arrow-left"
              :to="back ?? '/account/forms'"
              color="neutral"
              variant="subtle"
            />
            <UButton
              v-if="own.rights.canEdit"
              :label="t('forms.screens.mine.edit')"
              icon="i-lucide-pencil"
              color="neutral"
              variant="outline"
              @click="start"
            />
            <UButton
              v-if="own.rights.canWithdraw"
              :label="t('forms.screens.mine.withdraw')"
              icon="i-lucide-undo-2"
              color="error"
              variant="outline"
              @click="withdrawing = true"
            />
          </div>
        </template>
      </div>
    </DataBoundary>
    <UModal
      v-model:open="withdrawing"
      :title="t('forms.screens.mine.withdraw-title')"
      :description="t('forms.screens.mine.withdraw-help')"
    >
      <template
        v-if="withdrawFailure"
        #body
      >
        <RefusalNotice :refusal="withdrawFailure" />
      </template>
      <template #footer>
        <UButton
          :label="t('forms.screens.mine.withdraw-confirm')"
          color="error"
          loading-auto
          @click="withdraw"
        />
        <UButton
          :label="t('forms.screens.mine.withdraw-keep')"
          color="neutral"
          variant="ghost"
          @click="withdrawing = false"
        />
      </template>
    </UModal>
  </PageFrame>
</template>
