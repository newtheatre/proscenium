<!-- A company's Complimentary tickets tab (part 13): its arrangement in a fact strip with Change and End,
     or an empty state offering Set up, then every ask its contacts made. Ending is done at once, with Undo. -->
<script setup lang="ts">
import type { CompArrangementView } from '../../shared/views'

const props = defineProps<{ company: { id: string, name: string, archived: boolean } }>()
const { t } = useT()
const dates = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const path = computed(() => `/api/companies/${encodeURIComponent(props.company.id)}/comps`)
const { data, status, error, refresh } = await useAPI<CompArrangementView>(() => path.value, { key: `companies:comps:${props.company.id}` })
const editing = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const arrangement = computed(() => data.value?.arrangement ?? null)
const manage = computed(() => !!data.value?.canManage && !props.company.archived)
const facts = computed(() => {
  const a = arrangement.value
  if (!a) return []
  return [
    { label: t('companies.comps.fact.allowance'), value: t('companies.comps.fact.allowance-value', { count: a.places }), strong: true },
    { label: t('companies.comps.fact.reason'), value: a.reason ?? '' },
    { label: t('companies.comps.fact.approval'), value: t(a.needsApproval ? 'companies.comps.fact.approval-always' : 'companies.comps.fact.approval-beyond') },
    { label: t('companies.comps.fact.ends'), value: a.endsOn ? dates.day(a.endsOn) : t('companies.comps.fact.no-end') },
  ]
})

async function end() {
  const a = arrangement.value
  if (!a) return
  refusal.value = null
  try {
    await $api(`${path.value}/end` as string, { method: 'POST', body: {} })
    await refresh()
    offer(t('companies.comps.ended-toast', { name: props.company.name }), async () => {
      await $api(path.value as string, { method: 'PUT', body: { reasonTermId: a.reasonTermId, places: a.places, needsApproval: a.needsApproval, endsOn: a.endsOn, note: a.note } })
      await refresh()
    })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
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
      v-if="data"
      :title="t('companies.comps.title')"
      :description="arrangement ? t(arrangement.live ? 'companies.comps.description' : 'companies.comps.ended-description') : undefined"
    >
      <template
        v-if="manage && arrangement"
        #actions
      >
        <UButton
          v-if="arrangement.live"
          :label="t('companies.comps.end')"
          icon="i-lucide-circle-stop"
          color="neutral"
          variant="outline"
          loading-auto
          @click="end"
        />
        <UButton
          :label="t(arrangement.live ? 'companies.comps.change' : 'companies.comps.set-up')"
          :icon="arrangement.live ? 'i-lucide-pencil' : 'i-lucide-ticket'"
          color="neutral"
          variant="outline"
          @click="editing = true"
        />
      </template>
      <RefusalNotice :refusal="refusal" />
      <EmptyState
        v-if="!arrangement"
        :title="t('companies.comps.none')"
        :description="t(manage ? 'companies.comps.none-description' : 'companies.comps.none-view')"
        icon="i-lucide-ticket"
        :action="manage ? { label: t('companies.comps.set-up'), icon: 'i-lucide-ticket', onClick: () => { editing = true } } : undefined"
      />
      <template v-else>
        <StatusBadge
          v-if="!arrangement.live"
          :label="t('companies.comps.ended')"
          tone="neutral"
        />
        <FactStrip
          :facts="facts"
          row
        />
        <div
          v-if="arrangement.note"
          class="space-y-1 text-sm"
        >
          <p class="font-medium text-highlighted">
            {{ t('companies.comps.note') }}
          </p>
          <p class="whitespace-pre-line text-muted">
            {{ arrangement.note }}
          </p>
        </div>
      </template>
    </PageSection>
    <CompaniesCompAsks
      v-if="data?.arrangement"
      :asks="data.asks"
      :issuer="data.issuer"
    />
    <CompaniesCompsDialog
      v-if="data && manage"
      v-model:open="editing"
      :company="company"
      :view="data"
      @saved="refresh()"
    />
  </DataBoundary>
</template>
