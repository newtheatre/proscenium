<!-- Handing over a paper (EL-27, B8): find one person, see their standing checked live, and mark them
     voted in person. Nothing else shows who has or has not voted (R4). -->
<script setup lang="ts">
import type { DeskStanding } from '../../shared/views'
import type { ElectionsRefusal } from '../composables/useElectionWords'

const props = defineProps<{ electionId: string, open: boolean }>()
const emit = defineEmits<{ handed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const accountId = ref<string>()
const person = ref<DeskStanding | null>(null)
const refusal = ref<ElectionsRefusal | null>(null)
const busy = ref(false)
const base = computed(() => `/api/elections/${encodeURIComponent(props.electionId)}`)

watch(accountId, async (id) => {
  person.value = null
  refusal.value = null
  if (!id) return
  try {
    person.value = await $api<DeskStanding>(`${base.value}/desk/${encodeURIComponent(id)}`)
  }
  catch (error) {
    refusal.value = toRefusal(error)
  }
})

const standing = computed(() => {
  const p = person.value
  if (!p) return null
  if (p.standing === 'may-vote') return { color: 'success' as const, label: t('elections.desk.may-vote'), text: t('elections.desk.may-vote-text') }
  if (p.standing === 'voted') return { color: 'warning' as const, label: t('elections.desk.voted'), text: t(`elections.desk.voted-${p.channel}`) }
  return { color: 'error' as const, label: t('elections.desk.not-entitled'), text: p.reason }
})

async function handOver() {
  const p = person.value!
  busy.value = true
  try {
    await $api(`${base.value}/desk/${encodeURIComponent(p.accountId)}`, { method: 'POST', body: {} })
    toast.add({ title: t('elections.desk.handed', { name: p.name }), color: 'success' })
    accountId.value = undefined
    emit('handed')
  }
  catch (error) {
    refusal.value = toRefusal(error)
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <PageSection
    :title="t('elections.desk.find')"
    :description="t('elections.desk.find-help')"
  >
    <div class="space-y-4">
      <PersonPicker
        v-model="accountId"
        :endpoint="`${base}/voters`"
        :placeholder="t('elections.desk.search')"
        :disabled="!open"
      />
      <RefusalNotice :refusal="refusal" />
      <div
        v-if="person && standing"
        class="space-y-3 rounded-lg border border-default p-4"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-lg font-semibold text-highlighted">{{ person.name }}</span>
          <UBadge
            :color="standing.color"
            variant="subtle"
            :label="standing.label"
          />
        </div>
        <p class="text-sm text-muted">
          {{ standing.text }}
        </p>
        <UButton
          v-if="person.standing === 'may-vote' && open"
          size="xl"
          icon="i-lucide-file-check"
          :loading="busy"
          :label="t('elections.desk.hand-over')"
          @click="handOver"
        />
      </div>
    </div>
  </PageSection>
</template>
