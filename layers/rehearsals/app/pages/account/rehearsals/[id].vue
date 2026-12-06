<!-- A call (screen M2; rule V1): one of the person's calls in full, with their own times, the place,
     the running order, who else is called, the call's notes (never its private notes) and their answer. -->
<script setup lang="ts">
const { t } = useT()
const { dayNamed } = useDates()
const route = useRoute()
const mine = useMyRehearsals()
const { data, status, error, refresh, refusal } = mine
const call = computed(() => data.value?.calls.find(c => c.id === route.params.id) ?? null)
const title = computed(() => call.value ? mine.name(call.value) : data.value ? t('rehearsals.mine.not-found') : t('rehearsals.navigation.mine.label'))
const facts = computed(() => {
  const c = call.value
  if (!c) return []
  return [
    { label: t('rehearsals.mine.day'), value: dayNamed(c.fromAt ?? c.startsAt) },
    { label: t('rehearsals.mine.your-time'), value: mine.when(c) },
    { label: t('rehearsals.mine.where'), value: mine.place(c) || t('rehearsals.mine.nowhere') },
  ]
})
</script>

<template>
  <PageFrame
    :title="title"
    :trail="[{ label: t('rehearsals.navigation.mine.label'), to: '/account/rehearsals' }]"
    width="reading"
  >
    <template
      v-if="call"
      #status
    >
      <RehearsalsMyCallStatus :call="call" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh"
    >
      <EmptyState
        v-if="!call"
        :title="t('rehearsals.mine.not-found')"
        :description="t('rehearsals.mine.not-found-description')"
        icon="i-lucide-calendar-x"
      />
      <div
        v-else
        class="space-y-6"
      >
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-if="call.state === 'cancelled'"
          color="neutral"
          variant="subtle"
          icon="i-lucide-ban"
          :title="t('rehearsals.mine.cancelled')"
          :description="call.cancelNote ?? undefined"
        />
        <UAlert
          v-else-if="call.changed"
          color="warning"
          variant="subtle"
          icon="i-lucide-calendar-sync"
          :title="t('rehearsals.mine.changed-help')"
        />
        <FactStrip :facts="facts" />
        <RehearsalsMyCallAnswer
          :call="call"
          :mine="mine"
        />
        <PageSection
          v-if="call.order.length"
          :title="t('rehearsals.mine.running-order')"
        >
          <RecordList
            :label="t('rehearsals.mine.running-order')"
            flush
          >
            <RecordListItem
              v-for="u in call.order"
              :key="u.label"
              :name="[u.label, u.name].filter(Boolean).join(' ')"
              :description="u.atLocal ?? undefined"
            />
          </RecordList>
        </PageSection>
        <RehearsalsMyCallOthers :call="call" />
        <PageSection
          v-if="call.notes"
          :title="t('rehearsals.mine.notes')"
        >
          <p class="whitespace-pre-line">
            {{ call.notes }}
          </p>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
