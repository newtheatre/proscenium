<!-- A post's handover checklist (GV-12): the lines every new pack for the post starts with. Lines are
     written, moved and removed here and saved together; packs already open keep the lines they had. -->
<script setup lang="ts">
const props = defineProps<{ postId: string }>()
const { t } = useT()
const toast = useToast()
const { act, refusal, busy } = useGovernanceAct()
const path = computed(() => `/api/governance/posts/${encodeURIComponent(props.postId)}/checklist`)
const { data, status, error, refresh } = await useAPI<{ items: { id: string, text: string }[] }>(() => path.value, { key: `governance:checklist:${props.postId}` })
const rows = ref<{ key: string, id?: string, text: string }[]>([])
watch(data, (now) => { rows.value = (now?.items ?? []).map(i => ({ key: i.id, id: i.id, text: i.text })) }, { immediate: true })
const add = () => rows.value.push({ key: crypto.randomUUID(), text: '' })
const remove = (i: number) => rows.value.splice(i, 1)
function move(i: number, by: number) {
  const [row] = rows.value.splice(i, 1)
  rows.value.splice(i + by, 0, row!)
}
async function save() {
  const items = rows.value.filter(r => r.text.trim()).map(r => ({ ...(r.id ? { id: r.id } : {}), text: r.text.trim() }))
  if (!await act(path.value, { method: 'PUT', body: { items } })) return
  toast.add({ title: t('governance.checklist.saved'), color: 'success' })
  await refresh()
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageSection
      :title="t('governance.checklist.title')"
      :description="t('governance.checklist.description')"
    >
      <RefusalNotice :refusal="refusal" />
      <ol
        v-if="rows.length"
        class="space-y-2"
      >
        <li
          v-for="(row, i) in rows"
          :key="row.key"
          class="flex items-center gap-1"
        >
          <UInput
            v-model="row.text"
            :aria-label="t('governance.checklist.line', { number: i + 1 })"
            :maxlength="200"
            class="min-w-0 flex-1"
          />
          <IconButton
            icon="i-lucide-arrow-up"
            :label="t('governance.checklist.up', { number: i + 1 })"
            :disabled="i === 0"
            @click="move(i, -1)"
          />
          <IconButton
            icon="i-lucide-arrow-down"
            :label="t('governance.checklist.down', { number: i + 1 })"
            :disabled="i === rows.length - 1"
            @click="move(i, 1)"
          />
          <IconButton
            icon="i-lucide-x"
            :label="t('governance.checklist.remove', { number: i + 1 })"
            @click="remove(i)"
          />
        </li>
      </ol>
      <p
        v-else
        class="text-muted"
      >
        {{ t('governance.checklist.none') }}
      </p>
      <template #footer>
        <div class="flex flex-wrap justify-between gap-2">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-plus"
            :label="t('governance.checklist.add')"
            @click="add"
          />
          <UButton
            :label="t('governance.checklist.save')"
            :loading="busy"
            @click="save"
          />
        </div>
      </template>
    </PageSection>
  </DataBoundary>
</template>
