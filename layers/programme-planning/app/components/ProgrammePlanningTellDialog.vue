<!-- Tell acts (screen 10, PP-21, N5): who would be told what if this were sent now, then Send. The
     first notice lists every slot; a later one only what changed, old beside new. -->
<script setup lang="ts">
interface Owed { entryId: string, title: string, kind: 'slots' | 'changed' | 'cancelled', lines: { now: string | null, was: string | null, out?: true }[], recipients: string[] }

const props = defineProps<{ planId: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ told: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { refusal, toRefusal, submit } = usePlanDialog(open, () => emit('told'))
const owed = ref<Owed[] | null>(null)
const sending = ref(false)
const reachable = computed(() => (owed.value ?? []).filter(o => o.recipients.length))

watch(open, (shown) => {
  if (shown) void load()
})
async function load() {
  owed.value = null
  refusal.value = null
  try {
    owed.value = (await $api<{ notices: Owed[] }>(`/api/programme-planning/plans/${props.planId}/notices` as string)).notices
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const line = (l: Owed['lines'][number]) => l.now && l.was ? t('programme-planning.tell.moved', { now: l.now, was: l.was }) : l.now ?? t(l.out ? 'programme-planning.tell.taken-out' : 'programme-planning.tell.cancelled', { was: l.was ?? '' })
const who = (o: Owed) => o.recipients.length ? o.recipients.join(', ') : t('programme-planning.tell.nobody')
async function send() {
  sending.value = true
  await submit(() => $api(`/api/programme-planning/plans/${props.planId}/notices` as string, { method: 'POST', body: { count: reachable.value.length } }), t('programme-planning.tell.done', { count: reachable.value.length }))
  sending.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('programme-planning.tell.title')"
    :description="t('programme-planning.tell.description')"
  >
    <template #body>
      <RefusalNotice :refusal="refusal" />
      <EmptyState
        v-if="owed && !owed.length"
        :title="t('programme-planning.tell.none.title')"
        :description="t('programme-planning.tell.none.description')"
        icon="i-lucide-send"
      />
      <div
        v-else-if="owed"
        class="space-y-4"
      >
        <PageSection
          v-for="o in owed"
          :key="o.entryId"
          :title="o.title"
          :description="`${t(`programme-planning.tell.kind.${o.kind}`)} · ${who(o)}`"
        >
          <ul class="list-disc ps-5 text-sm">
            <li
              v-for="(l, i) in o.lines"
              :key="i"
            >
              {{ line(l) }}
            </li>
          </ul>
        </PageSection>
      </div>
    </template>
    <template
      v-if="reachable.length"
      #footer
    >
      <UButton
        class="ms-auto"
        :loading="sending"
        :label="t('programme-planning.tell.button', { count: reachable.length })"
        @click="send"
      />
    </template>
  </UModal>
</template>
