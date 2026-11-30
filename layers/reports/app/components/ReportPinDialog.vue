<!-- Pinning a report about the whole theatre to committee posts (REP-26): the posts it is pinned to,
     each with Unpin (Undo in the toast), and a post to pin it to next. -->
<script setup lang="ts">
interface Pins { pins: { id: string, postId: string, post: string }[], posts: { id: string, title: string }[] }

const props = defineProps<{ report: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const { $api } = useNuxtApp()
const { offer } = useUndo()
const { toRefusal, fieldErrors } = useRefusal()
const { data, refresh } = await useAPI<Pins>('/api/reports/pins', { query: { report: props.report }, key: `reports:pins:${props.report}`, immediate: false })

const form = reactive<{ postId: string | undefined }>({ postId: undefined })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const formEl = useTemplateRef<{ setErrors: (e: { name: string, message: string }[]) => void }>('formEl')
const saving = ref(false)

watch(open, async (now) => {
  if (!now) return
  refusal.value = null
  form.postId = undefined
  await refresh()
}, { immediate: true })

const choices = computed(() => (data.value?.posts ?? []).filter(p => !data.value?.pins.some(pin => pin.postId === p.id)).map(p => ({ value: p.id, label: p.title })))
const validate = () => form.postId ? [] : [{ name: 'postId', message: t('reports.pins.choose') }]

async function pin(postId: string) {
  await $api('/api/reports/pins', { method: 'POST', body: { report: props.report, postId } })
  await refresh()
}

async function add() {
  saving.value = true
  refusal.value = null
  try {
    const post = choices.value.find(c => c.value === form.postId)?.label ?? ''
    await pin(form.postId!)
    form.postId = undefined
    offer(t('reports.pins.pinned-toast', { post }))
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
  finally {
    saving.value = false
  }
}

async function unpin(row: Pins['pins'][number]) {
  try {
    await $api(`/api/reports/pins/${row.id}`, { method: 'DELETE' })
    await refresh()
    offer(t('reports.pins.unpinned-toast', { post: row.post }), () => pin(row.postId))
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('reports.pins.title')"
    :description="t('reports.pins.description')"
  >
    <template #body>
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="data && !data.pins.length"
          class="text-sm text-muted"
        >
          {{ t('reports.pins.none') }}
        </p>
        <ul
          v-else-if="data"
          class="divide-y divide-default"
        >
          <li
            v-for="row in data.pins"
            :key="row.id"
            class="flex items-center justify-between gap-2 py-2"
          >
            <span>{{ row.post }}</span>
            <IconButton
              icon="i-lucide-pin-off"
              :label="t('reports.pins.remove', { post: row.post })"
              @click="unpin(row)"
            />
          </li>
        </ul>
        <UForm
          id="reports-pin"
          ref="formEl"
          :attach="false"
          :state="form"
          :validate="validate"
          class="flex items-end gap-2"
          novalidate
          @submit="add"
        >
          <UFormField
            :label="t('reports.pins.post')"
            name="postId"
            class="flex-1"
          >
            <USelectMenu
              v-model="form.postId"
              :items="choices"
              value-key="value"
              :placeholder="t('reports.pins.choose')"
            />
          </UFormField>
          <UButton
            type="submit"
            :loading="saving"
            :label="t('reports.pins.add')"
          />
        </UForm>
      </div>
    </template>
  </UModal>
</template>
