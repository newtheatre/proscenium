<!-- The show report on the night (S20, PD-30): one column for a phone in the wings. The next moment is
     one tap; holds and a show stop below; a department and a note with "Action for next show"; Submit
     at the end, refused inline with what is missing. Taps and notes work without signal. -->
<script setup lang="ts">
import { missingToSubmit, nextTiming } from '../../../../shared/show-reports'

const { t } = useT()
const { brief, time } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.performance))
const { data, status, error, refresh, queue, timings, notes, tap, note } = await useLiveShowReport(id)
const { submit, busy } = await useShowReport(id)
const next = computed(() => nextTiming(timings.value, data.value?.acts ?? null))
// PD-49: past the act count the show is known to have, a further act is still one quieter tap away.
const another = computed(() => !next.value && data.value?.acts ? nextTiming(timings.value) : null)
const count = (kind: string) => timings.value.filter(x => x.kind === kind).length
const holding = computed(() => count('hold-start') > count('hold-end'))
const stopped = computed(() => count('show-stop') > count('show-resume'))
const missing = computed(() => missingToSubmit(timings.value).map(m => t(`productions.report.missing.${m}`)).join('; '))
const draft = reactive({ departmentTermId: undefined as string | undefined, body: '', action: false })
const departments = computed(() => (data.value?.departments ?? []).map(d => ({ value: d.id, label: d.name })))
const label = (x: { kind: string, act: number | null | undefined, curtain?: boolean }) => x.curtain ? t('productions.report.curtain-down') : t(`productions.report.timings.${x.kind}`, { act: x.act ?? '' })
const context = computed(() => data.value ? `${data.value.performance.productionTitle} · ${brief(data.value.performance.startsAt)}` : undefined)
// Submit stays pressable: pressed too soon, it says what is still to record (Matt's ruling on validity).
const tried = ref(false)
async function send() {
  tried.value = true
  if (missing.value) return
  await submit(null)
  await refresh()
}
const writable = computed(() => !!data.value?.can.write && data.value.report?.state !== 'submitted')

function addNote() {
  note({ departmentTermId: draft.departmentTermId ?? null, body: draft.body.trim(), action: draft.action })
  Object.assign(draft, { body: '', action: false })
}
</script>

<template>
  <PageLive
    :title="t('productions.report.title')"
    :context="context"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="mx-auto max-w-md space-y-6">
          <p
            v-if="d.houseCount != null"
            class="text-sm text-muted"
          >
            {{ t('productions.report.house-is', { count: d.houseCount }) }}
          </p>
          <UAlert
            v-if="d.report?.state === 'submitted'"
            color="success"
            variant="subtle"
            :title="t('productions.report.submitted-toast')"
          />
          <template v-if="writable">
            <UButton
              v-if="next"
              size="xl"
              block
              icon="i-lucide-timer"
              :label="label(next)"
              @click="tap(next.kind, next.act)"
            />
            <UButton
              v-if="another"
              block
              variant="ghost"
              color="neutral"
              :label="label(another)"
              @click="tap(another.kind, another.act)"
            />
            <div class="grid grid-cols-2 gap-3">
              <UButton
                size="lg"
                block
                variant="outline"
                :label="holding ? t('productions.report.end-hold') : t('productions.report.hold')"
                @click="tap(holding ? 'hold-end' : 'hold-start')"
              />
              <UButton
                size="lg"
                block
                variant="outline"
                :color="stopped ? 'neutral' : 'error'"
                :label="stopped ? t('productions.report.resume') : t('productions.report.show-stop')"
                @click="tap(stopped ? 'show-resume' : 'show-stop')"
              />
            </div>
          </template>
          <RecordList
            v-if="timings.length"
            :label="t('productions.report.timings-title')"
          >
            <RecordListItem
              v-for="x in timings"
              :key="x.id"
              icon="i-lucide-clock"
              :name="`${time(x.at)} ${label(x)}`"
              :description="x.waiting ? t('productions.report.waiting') : x.source === 'front-of-house' ? t('productions.report.from-front-of-house') : undefined"
            />
          </RecordList>
          <UForm
            v-if="writable"
            :state="draft"
            :validate="() => needs({ body: draft.body.trim() })"
            class="space-y-3"
            novalidate
            @submit="addNote"
          >
            <UFormField
              name="departmentTermId"
              :label="t('productions.report.department')"
            >
              <USelect
                v-model="draft.departmentTermId"
                :items="departments"
                :placeholder="t('productions.report.general')"
              />
            </UFormField>
            <UFormField
              name="body"
              :label="t('productions.report.note')"
              :help="t('productions.report.about-the-show')"
            >
              <UTextarea
                v-model="draft.body"
                :rows="3"
                maxlength="2000"
              />
            </UFormField>
            <USwitch
              v-model="draft.action"
              :label="t('productions.report.action-for-next-show')"
            />
            <UButton
              type="submit"
              block
              variant="outline"
              icon="i-lucide-plus"
              :label="t('productions.report.new-note')"
            />
          </UForm>
          <RecordList
            v-if="d.notes.length || notes.length"
            :label="t('productions.report.notes-title')"
          >
            <RecordListItem
              v-for="n in d.notes"
              :key="n.id"
              :icon="n.action ? 'i-lucide-circle-alert' : 'i-lucide-message-square'"
              :name="n.body"
              :description="[n.departmentName ?? t('productions.report.general'), n.action ? t('productions.report.action') : null].filter(Boolean).join(' · ')"
            />
            <RecordListItem
              v-for="n in notes"
              :key="n.id"
              :icon="n.action ? 'i-lucide-circle-alert' : 'i-lucide-message-square'"
              :name="n.body"
              :description="t('productions.report.waiting')"
            />
          </RecordList>
          <div
            v-if="d.can.submit && d.report"
            class="space-y-2"
          >
            <p
              v-if="tried && missing"
              class="text-sm text-error"
              role="alert"
            >
              {{ t('productions.report.still-to-record', { list: missing }) }}
            </p>
            <UButton
              size="lg"
              block
              :label="t('productions.report.submit')"
              :disabled="queue.count.value > 0"
              :loading="busy"
              @click="send"
            />
            <p
              v-if="queue.count.value > 0"
              class="text-sm text-muted"
            >
              {{ t('productions.report.submit-after-sending') }}
            </p>
          </div>
        </div>
      </template>
    </DataBoundary>
  </PageLive>
</template>
