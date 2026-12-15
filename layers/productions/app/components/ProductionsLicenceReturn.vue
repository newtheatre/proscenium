<!-- The royalty return (S4, PD-26): after the last performance, each performance's tickets, figure and royalty,
     with a box to type a figure the box office cannot give, and "Mark the return as sent". -->
<script setup lang="ts">
import type { LicenceRow, ReturnPanel } from '../../shared/rights'

const props = defineProps<{ productionId: string, licence: LicenceRow, canManage: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const { money } = useMoneyText()
const toast = useToast()
const path = computed(() => `/api/productions/${encodeURIComponent(props.productionId)}/licences/${props.licence.id}/return`)
const { data, refresh } = await useAPI<{ panel: ReturnPanel | null }>(path, { key: `productions:return:${props.licence.id}` })
const typed = reactive<Record<string, number | null>>({})
const total = computed(() => data.value?.panel?.totalMinor)

async function send() {
  try {
    const figures = Object.fromEntries(Object.entries(typed).filter((e): e is [string, number] => e[1] != null))
    await $api(path.value, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: { figures } })
    toast.add({ title: t('productions.return.sent-toast', { title: props.licence.workTitle }), color: 'success' })
    await refresh()
    emit('changed')
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
</script>

<template>
  <FieldGroup
    v-if="data?.panel"
    :title="data.panel.sent ? t('productions.return.sent-title') : t('productions.return.title')"
  >
    <RecordList :label="t('productions.return.title')">
      <RecordListItem
        v-for="line in data.panel.lines"
        :key="line.performanceId"
        :name="line.label ? `${dateTime(line.startsAt)}, ${line.label}` : dateTime(line.startsAt)"
        :description="[
          line.tickets != null ? t('productions.return.tickets', { count: line.tickets }) : null,
          line.figure != null ? t('productions.return.figure', { amount: money(line.figure, licence.currency) }) : null,
          line.royalty != null ? t('productions.return.royalty', { amount: money(line.royalty, licence.currency) }) : null,
        ].filter(Boolean).join(' · ')"
      >
        <FieldMoney
          v-if="line.figure == null && line.royalty == null && !data.panel.sent && canManage"
          v-model="typed[line.performanceId]"
          :currency="licence.currency"
          :aria-label="t('productions.return.type-figure')"
        />
      </RecordListItem>
    </RecordList>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-sm">
        {{ total != null ? t('productions.return.total', { amount: money(total, licence.currency) }) : t('productions.return.figures-needed') }}
      </p>
      <UButton
        v-if="canManage && !data.panel.sent"
        :label="t('productions.return.mark-sent')"
        loading-auto
        @click="send"
      />
    </div>
  </FieldGroup>
</template>
