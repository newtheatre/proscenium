<!-- The lead corrects a timing already recorded on the tonight board, or takes it back (NI-2). It
     opens on the latest timing. -->
<script setup lang="ts">
const props = defineProps<{ timings: { kind: string, at: number }[], /** The performance's API address. */ base: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()

const editing = ref<{ kind: string, at: number | null }>({ kind: '', at: null })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
const items = computed(() => props.timings.map(x => ({ value: x.kind, label: t(`front-of-house.timings.${x.kind}`) })))
const recorded = (kind: string) => props.timings.find(x => x.kind === kind)?.at ?? null
watch(open, (v) => {
  if (!v) return
  const last = props.timings[props.timings.length - 1]
  editing.value = { kind: last?.kind ?? '', at: last?.at ?? null }
  refusal.value = null
})
watch(() => editing.value.kind, (kind) => {
  if (kind) editing.value.at = recorded(kind)
})

async function run(call: () => Promise<unknown>, done: string) {
  refusal.value = null
  busy.value = true
  try {
    await call()
    toast.add({ title: done, color: 'success' })
    open.value = false
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}
const timing = () => t(`front-of-house.timings.${editing.value.kind}`)
const save = () => run(() => write(`${props.base}/timings`, { method: 'POST', body: { kind: editing.value.kind, at: editing.value.at } }), t('front-of-house.live.recorded', { timing: timing() }))
const remove = () => run(() => write(`${props.base}/timings/${editing.value.kind}`, { method: 'DELETE', body: {} }), t('front-of-house.live.timing-removed', { timing: timing() }))
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('front-of-house.live.edit-timings')"
    :description="t('front-of-house.live.edit-timings-help')"
  >
    <template #body>
      <UForm
        id="fh-timing"
        :state="editing"
        :validate="() => needs({ at: editing.at })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="kind"
          :label="t('front-of-house.live.timing')"
        >
          <USelect
            v-model="editing.kind"
            :items="items"
            size="xl"
          />
        </UFormField>
        <UFormField
          name="at"
          :label="t('front-of-house.live.timing-at')"
        >
          <FieldDateTime v-model="editing.at" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        color="error"
        variant="outline"
        size="xl"
        icon="i-lucide-trash-2"
        :loading="busy"
        :label="t('front-of-house.live.remove-timing')"
        @click="remove"
      />
      <UButton
        type="submit"
        form="fh-timing"
        size="xl"
        :loading="busy"
        :label="t('front-of-house.save')"
      />
    </template>
  </UModal>
</template>
