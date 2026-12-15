<!-- The report's notes (PD-28): by department, actions marked, corrections showing only the latest; after submit, addenda. -->
<script setup lang="ts">
import type { NoteRow, ShowReportView } from '../../shared/show-reports'

const props = defineProps<{ view: ShowReportView }>()
const emit = defineEmits<{ send: [path: string, method: 'POST', body: object, message?: string] }>()
const { t } = useT()
const { dateTime } = useDates()
const dialog = ref(false)
const correcting = ref<NoteRow | null>(null)
const draft = computed(() => props.view.report?.state !== 'submitted')
function write(note: NoteRow | null) {
  correcting.value = note
  dialog.value = true
}
const describe = (n: NoteRow) => [
  n.departmentName ?? t('productions.report.general'),
  n.kind === 'addendum' ? t('productions.report.addendum') : null,
  n.action ? t('productions.report.action') : null,
  n.corrected ? t('productions.report.corrected') : null,
  n.authorName ? t('productions.report.by', { name: n.authorName, when: dateTime(n.createdAt) }) : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <div class="space-y-3">
    <p
      v-if="!view.notes.length"
      class="text-sm text-muted"
    >
      {{ t('productions.report.no-notes') }}
    </p>
    <RecordList
      v-else
      :label="t('productions.report.notes-title')"
    >
      <RecordListItem
        v-for="n in view.notes"
        :key="n.id"
        :icon="n.action ? 'i-lucide-circle-alert' : 'i-lucide-message-square'"
        :name="n.body"
        :description="describe(n)"
      >
        <UButton
          v-if="draft && n.mine && n.kind === 'note' && view.can.write"
          size="sm"
          variant="ghost"
          :label="t('productions.report.correct')"
          @click="write(n)"
        />
      </RecordListItem>
    </RecordList>
    <UButton
      v-if="view.can.write"
      variant="outline"
      icon="i-lucide-plus"
      :label="draft ? t('productions.report.new-note') : t('productions.report.new-addendum')"
      @click="write(null)"
    />
    <ProductionsReportNoteDialog
      v-model:open="dialog"
      :view="view"
      :note="correcting"
      @send="(...a) => emit('send', ...a)"
    />
  </div>
</template>
