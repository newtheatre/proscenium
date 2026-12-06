<!-- The report's moments (PD-28): the next one a tap away, holds and a show stop, and each time editable.
     A time prefilled from front of house says so until someone types over it. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { nextTiming } from '../../shared/show-reports'
import type { NextTiming, ShowReportView, TimingRow } from '../../shared/show-reports'

const props = defineProps<{ view: ShowReportView, busy: boolean }>()
const emit = defineEmits<{ send: [path: string, method: 'POST' | 'PATCH' | 'DELETE', body: object, message?: string] }>()
const { t } = useT()
const { time } = useDates()
const editing = ref<TimingRow | null>(null)
const at = ref<number | null>(null)
const writable = computed(() => props.view.can.write && props.view.report?.state !== 'submitted')
const holding = computed(() => props.view.timings.filter(x => x.kind === 'hold-start').length > props.view.timings.filter(x => x.kind === 'hold-end').length)
const stopped = computed(() => props.view.timings.filter(x => x.kind === 'show-stop').length > props.view.timings.filter(x => x.kind === 'show-resume').length)
const label = (x: Pick<TimingRow, 'kind' | 'act'> & { curtain?: boolean }) => x.curtain ? t('productions.report.curtain-down') : t(`productions.report.timings.${x.kind}`, { act: x.act ?? '' })
const tap = (body: object) => emit('send', '/timings', 'POST', body)
const tapNext = (x: NextTiming) => tap({ kind: x.kind, act: x.act })
// PD-49: past the act count the show is known to have, a further act is still one quieter tap away.
const another = computed(() => !props.view.next && props.view.acts ? nextTiming(props.view.timings) : null)

function edit(x: TimingRow) {
  editing.value = x
  at.value = x.at
}
function save() {
  if (editing.value && at.value) emit('send', `/timings/${editing.value.id}`, 'PATCH', { at: at.value }, t('productions.report.time-changed', { moment: label(editing.value) }))
  editing.value = null
}
const actions = (x: TimingRow): DropdownMenuItem[] => [
  { label: t('productions.report.change-time'), icon: 'i-lucide-clock', onSelect: () => edit(x) },
  { label: t('productions.report.remove-time'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('send', `/timings/${x.id}`, 'DELETE', {}, t('productions.report.time-removed', { moment: label(x) })) },
]
</script>

<template>
  <div class="space-y-3">
    <div
      v-if="writable"
      class="flex flex-wrap gap-2"
    >
      <UButton
        v-if="view.next"
        variant="outline"
        icon="i-lucide-timer"
        :label="label(view.next)"
        :loading="busy"
        @click="tapNext(view.next)"
      />
      <UButton
        v-if="another"
        variant="ghost"
        color="neutral"
        :label="label(another)"
        @click="tapNext(another)"
      />
      <UButton
        variant="outline"
        :label="holding ? t('productions.report.end-hold') : t('productions.report.hold')"
        @click="tap({ kind: holding ? 'hold-end' : 'hold-start' })"
      />
      <UButton
        variant="outline"
        :color="stopped ? 'neutral' : 'error'"
        :label="stopped ? t('productions.report.resume') : t('productions.report.show-stop')"
        @click="tap({ kind: stopped ? 'show-resume' : 'show-stop' })"
      />
    </div>
    <p
      v-if="!view.timings.length"
      class="text-sm text-muted"
    >
      {{ t('productions.report.no-timings') }}
    </p>
    <RecordList
      v-else
      :label="t('productions.report.timings-title')"
    >
      <RecordListItem
        v-for="x in view.timings"
        :key="x.id"
        icon="i-lucide-clock"
        :name="`${time(x.at)} ${label(x)}`"
        :description="x.source === 'front-of-house' ? t('productions.report.from-front-of-house') : undefined"
      >
        <RowActions
          v-if="writable"
          :items="actions(x)"
          :label="t('core.list.actions-for', { row: label(x) })"
        />
      </RecordListItem>
    </RecordList>
    <UModal
      :open="!!editing"
      :title="editing ? t('productions.report.change-time-title', { moment: label(editing) }) : ''"
      @update:open="v => { if (!v) editing = null }"
    >
      <template #body>
        <UFormField
          name="at"
          :label="t('productions.report.time')"
        >
          <FieldDateTime v-model="at" />
        </UFormField>
      </template>
      <template #footer>
        <UButton
          :label="t('productions.report.save-time')"
          @click="save"
        />
      </template>
    </UModal>
  </div>
</template>
