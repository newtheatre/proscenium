<!-- A Governance dialogue's buttons: Cancel, and the submit for the form it names. -->
<script setup lang="ts">
const props = defineProps<{ form: string, busy: boolean, label?: string, danger?: boolean }>()
const emit = defineEmits<{ cancel: [] }>()
const { t } = useT()
</script>

<template>
  <div class="flex w-full justify-end gap-2">
    <UButton
      color="neutral"
      variant="ghost"
      :label="t('governance.form.cancel')"
      @click="emit('cancel')"
    />
    <UButton
      type="submit"
      :form="props.form"
      :color="props.danger ? 'error' : 'primary'"
      :loading="props.busy"
      :label="props.label ?? t('governance.form.save')"
    />
  </div>
</template>
