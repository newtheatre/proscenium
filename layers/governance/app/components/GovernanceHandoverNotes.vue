<!-- The outgoing holder's notes (GV-13): each a heading and Markdown, in the order written. Writing,
     rewriting and removing a note stop once the pack is received. -->
<script setup lang="ts">
import type { PackNote } from '../../server/handover/detail'

defineProps<{ notes: PackNote[], canWrite: boolean, busy: boolean }>()
const emit = defineEmits<{ save: [note: Pick<PackNote, 'heading' | 'body'> & { id?: string }], remove: [note: PackNote] }>()
const { t } = useT()
const { dateTime } = useDates()
const editing = ref<PackNote | null>(null)
const open = ref(false)
function write(note: PackNote | null) {
  editing.value = note
  open.value = true
}
function save(note: Pick<PackNote, 'heading' | 'body'> & { id?: string }) {
  emit('save', note)
  open.value = false
}
const items = (note: PackNote) => [
  { label: t('governance.handover-record.edit-note'), icon: 'i-lucide-pencil', onSelect: () => write(note) },
  { label: t('governance.handover-record.remove-note'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('remove', note) },
]
</script>

<template>
  <PageSection
    :title="t('governance.handover-record.notes')"
    :description="t('governance.handover-record.notes-help')"
  >
    <template
      v-if="canWrite"
      #actions
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-plus"
        :label="t('governance.handover-record.add-note')"
        @click="write(null)"
      />
    </template>
    <div
      v-if="notes.length"
      class="divide-y divide-default"
    >
      <article
        v-for="note in notes"
        :key="note.id"
        class="py-4 first:pt-0 last:pb-0"
      >
        <header class="flex items-start gap-2">
          <div class="min-w-0 flex-1">
            <h3 class="font-semibold text-highlighted">
              {{ note.heading }}
            </h3>
            <p class="text-sm text-muted">
              {{ t('governance.handover-record.written-by', { name: note.author, when: dateTime(note.updatedAt) }) }}
            </p>
          </div>
          <RowActions
            v-if="canWrite"
            :items="items(note)"
            :label="t('governance.handover-record.note-actions', { heading: note.heading })"
          />
        </header>
        <MarkdownText
          :text="note.body"
          class="mt-2"
        />
      </article>
    </div>
    <p
      v-else
      class="text-muted"
    >
      {{ t('governance.handover-record.no-notes') }}
    </p>
    <GovernanceNoteDialog
      v-model:open="open"
      :note="editing"
      :busy="busy"
      @save="save"
    />
  </PageSection>
</template>
