<!-- The publish review (PP-05, PP-06, U2 and U3): what will be scheduled, what stops it, and what
     goes public. The button carries the count, and the version and count it showed are sent with it. -->
<script setup lang="ts">
import { asksAttention } from '../../shared/warnings'
import type { Warning } from '../../shared/warnings'

interface Draft { performanceId: string, title: string, space: string, startsAt: number, warnings: Warning[] }
interface Review { version: number, count: number, drafts: Draft[], productions: { publish: { id: string, title: string }[], stay: { id: string, title: string, needs: string[] }[] }, told: { people: number, manual: boolean } }

const props = defineProps<{ planId: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ published: [] }>()
const { t } = useT()
const warningWords = useWarningWords()
const { dayNamed, time } = useDates()
const { $api } = useNuxtApp()
const { refusal, toRefusal, submit } = usePlanDialog(open, () => emit('published'))
const review = ref<Review | null>(null)
const busy = ref(false)

watch(open, async (v) => {
  if (!v) return
  review.value = null
  refusal.value = null
  try {
    review.value = await $api<Review>(`/api/programme-planning/plans/${props.planId}/publish` as string)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
})
const stopped = computed(() => (review.value?.drafts ?? []).filter(d => d.warnings.some(w => w.hard)))
const noted = computed(() => (review.value?.drafts ?? []).filter(d => !d.warnings.some(w => w.hard) && d.warnings.some(asksAttention)))
const when = (d: Draft) => t('programme-planning.publish.when', { day: dayNamed(d.startsAt), time: time(d.startsAt), space: d.space })
const said = (d: Draft) => [...new Set(d.warnings.filter(w => w.hard || asksAttention(w)).map(warningWords))].join(', ')

async function go() {
  busy.value = true
  await submit(
    () => $api(`/api/programme-planning/plans/${props.planId}/publish` as string, { method: 'POST', body: { version: review.value!.version, count: review.value!.count } }),
    t('programme-planning.publish.done', { count: review.value!.count }),
  )
  busy.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('programme-planning.publish.title')"
    :description="t('programme-planning.publish.description')"
  >
    <template #body>
      <RefusalNotice :refusal="refusal" />
      <div
        v-if="review"
        class="space-y-4"
      >
        <EmptyState
          v-if="!review.count"
          :title="t('programme-planning.publish.nothing.title')"
          :description="t('programme-planning.publish.nothing.description')"
          icon="i-lucide-calendar-check"
        />
        <template v-else>
          <FactStrip
            :facts="[
              { label: t('programme-planning.publish.to-schedule'), value: String(review.count) },
              { label: t('programme-planning.publish.stopped'), value: String(stopped.length) },
              { label: t('programme-planning.publish.productions'), value: String(review.productions.publish.length) },
              { label: t(review.told.manual ? 'programme-planning.publish.told-manual' : 'programme-planning.publish.told'), value: String(review.told.people) },
            ]"
          />
          <FieldGroup
            v-if="stopped.length"
            :title="t('programme-planning.publish.stopped')"
          >
            <RecordList :label="t('programme-planning.publish.stopped')">
              <RecordListItem
                v-for="d in stopped"
                :key="d.performanceId"
                icon="i-lucide-octagon-x"
                :name="d.title"
                :description="`${when(d)} · ${said(d)}`"
              />
            </RecordList>
          </FieldGroup>
          <FieldGroup
            v-if="noted.length"
            :title="t('programme-planning.publish.noted')"
          >
            <RecordList :label="t('programme-planning.publish.noted')">
              <RecordListItem
                v-for="d in noted"
                :key="d.performanceId"
                icon="i-lucide-info"
                :name="d.title"
                :description="`${when(d)} · ${said(d)}`"
              />
            </RecordList>
          </FieldGroup>
          <FieldGroup
            v-if="review.productions.stay.length"
            :title="t('programme-planning.publish.stay')"
          >
            <RecordList :label="t('programme-planning.publish.stay')">
              <RecordListItem
                v-for="p in review.productions.stay"
                :key="p.id"
                icon="i-lucide-file-pen"
                :name="p.title"
                :description="t('programme-planning.publish.stay-needs', { needs: p.needs.join(', ') })"
              />
            </RecordList>
          </FieldGroup>
          <p class="text-sm text-muted">
            {{ t('programme-planning.publish.not-on-sale') }}
          </p>
        </template>
      </div>
    </template>
    <template
      v-if="review?.count"
      #footer
    >
      <UButton
        class="ms-auto"
        :loading="busy"
        :disabled="stopped.length > 0"
        :label="t('programme-planning.publish.button', { count: review.count })"
        @click="go"
      />
    </template>
  </UModal>
</template>
