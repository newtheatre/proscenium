<!-- The rehearsal report (P7; rules R1 to R3): a summary, then one note per department, each of which
     may be an action. Send says who will receive it; once sent, new notes go out as additions. -->
<script setup lang="ts">
const props = defineProps<{ callId: string }>()
const { t } = useT()
const report = useRehearsalsReport(() => props.callId)
const { answer, summary, notes, busy, sent } = report
const departments = computed(() => (answer.value?.departments ?? []).map(d => ({ value: d.id, label: d.label })))
const to = computed(() => answer.value?.recipients.join(', ') || t('rehearsals.report.nobody'))
watch(() => props.callId, () => report.load(), { immediate: true })
</script>

<template>
  <section
    class="space-y-3 rounded-lg border border-default p-3"
    :aria-label="t('rehearsals.report.title')"
  >
    <h3 class="text-sm font-semibold">
      {{ t('rehearsals.report.title') }}
      <UBadge
        v-if="sent"
        color="neutral"
        variant="subtle"
        :label="t('rehearsals.report.state-sent')"
      />
    </h3>
    <UFormField
      name="summary"
      :label="t('rehearsals.report.summary')"
      :hint="t('core.form.optional')"
    >
      <UTextarea
        v-model="summary"
        :rows="3"
        maxlength="4000"
        :disabled="sent"
      />
    </UFormField>
    <RehearsalsReportNote
      v-for="(note, i) in notes"
      :key="note.id ?? `new-${i}`"
      v-model="notes[i]!"
      :departments="departments"
      @remove="report.removeNote(i)"
    />
    <UButton
      color="neutral"
      variant="outline"
      size="sm"
      icon="i-lucide-plus"
      :label="t('rehearsals.report.add-note')"
      @click="report.addNote()"
    />
    <p
      v-if="!sent"
      class="text-sm text-muted"
    >
      {{ t('rehearsals.report.goes-to', { people: to }) }}
    </p>
    <div class="flex flex-wrap justify-end gap-2">
      <UButton
        color="neutral"
        variant="outline"
        :label="sent ? t('rehearsals.report.send-additions') : t('rehearsals.report.save')"
        :loading="busy"
        @click="report.save()"
      />
      <UButton
        v-if="!sent"
        icon="i-lucide-send"
        :label="t('rehearsals.report.send')"
        :loading="busy"
        @click="report.send()"
      />
    </div>
  </section>
</template>
