<!-- A window on a person's console page that asks for one reason before a serious act, such as
     disabling the account or starting an erasure, and then does it. -->
<script setup lang="ts">
const props = defineProps<{ title: string, description: string, legend: string, items: { value: string, label: string }[], button: string, act: (reason: string) => Promise<unknown> }>()
const open = defineModel<boolean>('open', { required: true })
const reason = defineModel<string>({ required: true })

async function go() {
  await props.act(reason.value)
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
  >
    <template #body>
      <UFormField :label="legend">
        <URadioGroup
          v-model="reason"
          :items="items"
        />
      </UFormField>
    </template>
    <template #footer>
      <UButton
        color="error"
        loading-auto
        :label="button"
        @click="go"
      />
    </template>
  </UModal>
</template>
