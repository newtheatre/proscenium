<!-- One note of a rehearsal report (P7; rule R1): its department, the words, and whether it is an
     action. A note already sent stays as it was and shows whether its action is done. -->
<script setup lang="ts">
import type { ReportInput } from '../../shared/reports'

const note = defineModel<ReportInput['notes'][number] & { fixed: boolean }>({ required: true })
defineProps<{ departments: { value: string, label: string }[] }>()
const emit = defineEmits<{ remove: [] }>()
const { t } = useT()
</script>

<template>
  <div class="space-y-2 rounded-md border border-default p-2">
    <div class="flex flex-wrap items-center gap-2">
      <USelect
        v-model="note.departmentTermId"
        :items="departments"
        :aria-label="t('rehearsals.report.department')"
        :disabled="note.fixed"
        class="w-48"
      />
      <UCheckbox
        v-model="note.isAction"
        :label="t('rehearsals.report.action')"
        :disabled="note.fixed"
      />
      <IconButton
        v-if="!note.fixed"
        class="ms-auto"
        icon="i-lucide-trash-2"
        :label="t('rehearsals.report.remove-note')"
        @click="emit('remove')"
      />
    </div>
    <UTextarea
      v-model="note.body"
      :rows="2"
      maxlength="2000"
      :aria-label="t('rehearsals.report.note')"
      :disabled="note.fixed"
    />
  </div>
</template>
