<!-- "Can't make it" (rule A1): a short note for the stage manager, who is told at once. It does not
     change who is called; the manager decides. -->
<script setup lang="ts">
const props = defineProps<{ callName: string, send: (note: string | null) => Promise<boolean> }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const note = ref('')
const busy = ref(false)

watch(open, (now) => {
  if (now) note.value = ''
})

async function save() {
  busy.value = true
  try {
    if (await props.send(note.value.trim() || null)) open.value = false
  }
  finally { busy.value = false }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('rehearsals.mine.cannot-title', { call: props.callName })"
    :description="t('rehearsals.mine.cannot-help')"
  >
    <template #body>
      <UFormField
        :label="t('rehearsals.mine.cannot-note')"
        :hint="t('core.form.optional')"
      >
        <UTextarea
          v-model="note"
          :rows="3"
          :maxlength="300"
          autoresize
        />
      </UFormField>
    </template>
    <template #footer>
      <UButton
        :label="t('rehearsals.mine.cannot-send')"
        :loading="busy"
        @click="save"
      />
    </template>
  </UModal>
</template>
