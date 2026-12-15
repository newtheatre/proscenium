<!-- Publishing (FB-207): what would change, how much it matters to answers already given, and
     anything that stops it, shown before the author confirms. A form's first publish also asks who
     can answer and shares it in the same step, so its address is ready as soon as it is live. A
     draft started for a record (`place`, part 17) asks instead how it is offered there, and saves
     that to its place before it is published, so it is live there on the terms chosen. -->
<script setup lang="ts">
import type { Problem } from '../../shared/engine'
import type { FormsPublished } from '../composables/useFormsBuilderScreen'
import { formsPlaceName, formsTermsBody, formsTermsFrom, type FormsPlace, type FormsStoredTerms, type FormsTerms } from '../utils/forms-terms'

interface Change { kind: 'added' | 'retired' | 'changed', impact: 'safe' | 'caution' | 'breaking', questionId: string, label: string, what: string[] }
interface Plan { editRevision: number, number: number, unchanged: boolean, problems: Problem[], refusals: { code: string, reason: string, questionId?: string }[], impact: Change['impact'], changes: Change[] }

const props = defineProps<{ formId: string, first?: boolean, place?: FormsPlace | null, anonymous?: boolean }>()
const emit = defineEmits<{ published: [done: FormsPublished], settings: [], go: [at: string] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const builder = useBuilder()
const placeAt = computed(() => props.place ? `/api/forms/slots/${encodeURIComponent(props.place.slot)}/${encodeURIComponent(props.place.subject)}` : '')
const terms = ref<FormsTerms>(formsTermsFrom(null, true))
const termsEl = useFormRef('termsEl')

const plan = ref<Plan | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const confirmed = ref(false)
const unconfirmed = ref(false)
// A form made only to be attached to another record is published without a link of its own.
const audience = ref<'anyone' | 'signed_in' | 'none'>('anyone')
const audiences = computed(() => [...(['anyone', 'signed_in'] as const).map(value => ({ value, label: t(`forms.screens.link.audience-${value}`) })), { value: 'none' as const, label: t('forms.screens.publish.share-later') }])
watch(open, async (now) => {
  if (!now) return
  plan.value = null
  refusal.value = null
  confirmed.value = false
  unconfirmed.value = false
  try {
    await builder.flush()
    const [next, held] = await Promise.all([
      $api<Plan>(`/api/forms/forms/${props.formId}/publish`),
      props.place ? $api<{ attached: (FormsStoredTerms & { formId: string })[] }>(placeAt.value) : null,
    ])
    terms.value = formsTermsFrom(held?.attached.find(a => a.formId === props.formId) ?? null, true)
    plan.value = next
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
})
const errors = computed(() => plan.value?.problems.filter(p => p.level === 'error') ?? [])
const warnings = computed(() => plan.value?.problems.filter(p => p.level === 'warning') ?? [])
const blocked = computed(() => !plan.value || errors.value.length > 0 || plan.value.refusals.length > 0 || plan.value.unchanged)
const tone = { safe: 'success', caution: 'warning', breaking: 'danger' } as const
const describe = (c: Change) => [t(`forms.screens.publish.kind-${c.kind}`), ...c.what.map(w => t(`forms.screens.publish.what.${w}`))].join(' · ')
function goTo(id?: string) {
  if (!id) return
  builder.select(id)
  open.value = false
}
function toProblem(at: string) {
  open.value = false
  emit('go', at)
}
function toSettings() {
  open.value = false
  emit('settings')
}
async function publish() {
  if (!plan.value) return
  if (plan.value.impact === 'breaking' && !confirmed.value) {
    unconfirmed.value = true
    return
  }
  refusal.value = null
  // The place's terms are saved first: a refusal there (dates the wrong way round) stops before anything is live.
  const body = props.place ? formsTermsBody(terms.value, true) : null
  try {
    if (body) await $api(`${placeAt.value}/${props.formId}` as string, { method: 'PUT', body })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    termsEl.value?.setErrors(fieldErrors(refusal.value))
    return
  }
  try {
    const done = await $api<{ number: number }>(`/api/forms/forms/${props.formId}/publish`, { method: 'POST', body: { editRevision: plan.value.editRevision, confirm: confirmed.value } })
    // Shared with the choice made here; if that is refused the form is still published, and Share says so.
    const shared = !body && props.first && audience.value !== 'none' && await $api(`/api/forms/forms/${props.formId}/link` as string, { method: 'PUT', body: { audience: audience.value, opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, status: 'active' } }).then(() => true, () => false)
    open.value = false
    emit('published', { number: done.number, shared, ...(body ? { terms: body } : {}) })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="plan ? t('forms.screens.publish.title', { n: plan.number }) : t('forms.screens.publish.button')"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="!plan && !refusal"
          class="text-sm text-muted"
        >
          {{ t('forms.screens.publish.checking') }}
        </p>
        <template v-if="plan">
          <UAlert
            v-if="errors.length"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('forms.screens.publish.problems', { count: errors.length })"
            :description="t('forms.screens.publish.problems-help')"
          />
          <ul
            v-if="errors.length"
            class="space-y-1"
          >
            <li
              v-for="(p, i) in errors"
              :key="i"
            >
              <button
                type="button"
                class="flex w-full items-start gap-2 rounded-md p-2 text-left text-sm hover:bg-elevated"
                @click="toProblem(p.at)"
              >
                <UIcon
                  name="i-lucide-circle-alert"
                  class="mt-0.5 shrink-0 text-error"
                />
                <span><span class="font-medium">{{ formsProblemName(builder.definition.value, p.at, t) }}</span><br>{{ formsProblemWords(builder.definition.value, p, t) }}</span>
              </button>
            </li>
          </ul>
          <UAlert
            v-for="r in plan.refusals"
            :key="r.code + (r.questionId ?? '')"
            color="error"
            variant="subtle"
            icon="i-lucide-octagon-alert"
            :title="r.reason"
            :actions="r.questionId ? [{ label: t('forms.screens.publish.show'), color: 'neutral', variant: 'outline', onClick: () => goTo(r.questionId) }] : r.code === 'forms.publish.retention-needed' ? [{ label: t('forms.screens.settings.title'), color: 'neutral', variant: 'outline', onClick: toSettings }] : undefined"
          />
          <UAlert
            v-if="plan.unchanged"
            color="neutral"
            variant="subtle"
            icon="i-lucide-info"
            :title="t('forms.screens.publish.unchanged')"
          />
          <template v-else-if="!errors.length && !plan.refusals.length">
            <div class="flex items-center gap-2">
              <StatusBadge
                :tone="tone[plan.impact]"
                :label="t(`forms.screens.publish.impact-${plan.impact}`)"
              />
              <p class="text-sm text-muted">
                {{ t(`forms.screens.publish.impact-${plan.impact}-help`) }}
              </p>
            </div>
            <RecordList
              v-if="plan.changes.length"
              :label="t('forms.screens.publish.changes')"
            >
              <RecordListItem
                v-for="c in plan.changes"
                :key="c.questionId"
                :name="c.label || t('forms.screens.builder.untitled')"
                :description="describe(c)"
              >
                <StatusBadge
                  v-if="c.impact !== 'safe'"
                  :tone="tone[c.impact]"
                  :label="t(`forms.screens.publish.impact-${c.impact}`)"
                />
              </RecordListItem>
            </RecordList>
            <p
              v-else
              class="text-sm text-muted"
            >
              {{ t('forms.screens.publish.layout-only') }}
            </p>
            <p
              v-if="warnings.length"
              class="text-sm text-warning"
            >
              {{ t('forms.screens.publish.warnings', { count: warnings.length }) }}
            </p>
            <FieldGroup
              v-if="place"
              :title="t('forms.screens.publish.place-terms')"
              :description="t('forms.screens.publish.place-terms-help', { place: formsPlaceName(place, t) })"
            >
              <UForm
                id="forms-publish-terms"
                ref="termsEl"
                :state="terms"
                class="space-y-4"
                novalidate
                @submit="publish"
              >
                <FormsTermsFields
                  v-model="terms"
                  :anonymous="anonymous ?? false"
                  place
                />
              </UForm>
            </FieldGroup>
            <UFormField
              v-else-if="first"
              :label="t('forms.screens.link.audience')"
              :help="t('forms.screens.publish.share-help')"
            >
              <USelect
                v-model="audience"
                :items="audiences"
                class="min-w-56"
              />
            </UFormField>
            <UFormField
              v-if="plan.impact === 'breaking'"
              :error="unconfirmed && !confirmed ? t('forms.screens.publish.confirm-needed') : undefined"
            >
              <UCheckbox
                v-model="confirmed"
                :label="t('forms.screens.publish.confirm')"
                :description="t('forms.screens.publish.confirm-help')"
              />
            </UFormField>
          </template>
        </template>
      </div>
    </template>
    <template #footer>
      <UButton
        v-if="!blocked"
        loading-auto
        :label="t('forms.screens.publish.do', { n: plan!.number })"
        icon="i-lucide-send"
        @click="publish"
      />
      <UButton
        :label="t(blocked ? 'forms.screens.publish.close' : 'forms.screens.publish.cancel')"
        color="neutral"
        variant="ghost"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
