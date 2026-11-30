<!-- PP-18, rule P5: an accepted entry added to the line-up of a performance on the day shown, after
     saying which one (already chosen when it was dropped on the show), or a candidate pencilled into it. It joins at the end. -->
<script setup lang="ts">
const { t } = useT()
const props = defineProps<{ planId: string, version: number, entry: { id: string, title: string, host?: string, pencil?: boolean } | null, hosts: { value: string, label: string }[] }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('saved'))
const { $api } = useNuxtApp()
const host = ref<string | undefined>()
watch(open, (v) => {
  if (v) {
    host.value = props.entry?.host ?? (props.hosts.length === 1 ? props.hosts[0]!.value : undefined)
    refusal.value = null
  }
})
const hostName = computed(() => props.hosts.find(h => h.value === host.value)?.label ?? '')
const words = (key: string) => `programme-planning.line-up.${props.entry?.pencil ? `pencil-${key}` : key}`

function save() {
  const entry = props.entry!
  return submit(
    () => $api(`/api/programme-planning/plans/${props.planId}/line-ups` as string, { method: 'POST', body: { entryId: entry.id, performanceId: host.value, version: props.version } }),
    t(entry.pencil ? 'programme-planning.line-up.pencilled' : 'programme-planning.line-up.added', { title: entry.title, host: hostName.value }),
  )
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(words('title'), { title: entry?.title ?? '' })"
    :description="t(words('description'))"
  >
    <template #body>
      <p
        v-if="!hosts.length"
        class="text-sm text-muted"
      >
        {{ t('programme-planning.line-up.no-hosts') }}
      </p>
      <UForm
        v-else
        id="programme-planning-line-up"
        ref="formEl"
        :state="{ host }"
        :validate="() => needs({ host })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="host"
          :label="t('programme-planning.line-up.host')"
        >
          <USelect
            v-model="host"
            :items="hosts"
            :placeholder="t('programme-planning.line-up.choose')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        v-if="hosts.length"
        type="submit"
        form="programme-planning-line-up"
        class="ms-auto"
        :loading="formEl?.loading"
        :label="t(words('add'))"
      />
    </template>
  </UModal>
</template>
