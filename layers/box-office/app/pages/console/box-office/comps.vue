<!-- Complimentary tickets (Box office specification, part 6; BO-62, BO-63): every comp in view under the
     performance it is for, with how much of that performance's limit is given and what is asked. Requests
     waiting for this person, their own and every comp given, desk ones included, sit together by night. -->
<script setup lang="ts">
definePageMeta({ layout: 'console' })

const { t } = useT()
const { data, status, error, refresh, yours, closed, busy, act } = await useComps()

// With box-office.comps.needs-approval off, asking issues the tickets at once.
const direct = computed(() => data.value?.needsApproval === false)
const asking = ref(false)
const preset = ref<string>()
const showEarlier = ref(false)
const showClosed = ref(false)
const nights = computed(() => compNights({ waiting: data.value?.waiting ?? [], yours: yours.value, given: data.value?.given ?? [], cap: data.value?.cap ?? null, now: data.value?.now ?? 0 }))
const offered = computed(() => new Set((data.value?.performances ?? []).map(p => p.id)))
const empty = computed(() => !!data.value && !nights.value.coming.length && !nights.value.earlier.length && !closed.value.length)
const { ticketsFor, when, how } = useCompWords()
function ask(performanceId?: string) {
  preset.value = performanceId
  asking.value = true
}
</script>

<template>
  <PageFrame
    :title="t('box-office.navigation.comps.label')"
    :description="direct ? t('box-office.comps.description-direct') : t('box-office.comps.description')"
  >
    <template
      v-if="data?.performances.length"
      #primary
    >
      <UButton
        icon="i-lucide-gift"
        :label="t(`box-office.comps.ask.title${direct ? '-direct' : ''}`)"
        @click="ask()"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="empty"
          :title="t('box-office.comps.empty.title')"
          :description="t(`box-office.comps.ask.empty-description${direct ? '-direct' : ''}`)"
          icon="i-lucide-gift"
        />
        <div
          v-else
          class="space-y-6"
        >
          <BoxOfficeCompsNight
            v-for="night in nights.coming"
            :key="night.performanceId"
            :night="night"
            :cap="d.cap"
            :busy="busy"
            :direct="direct"
            :can-ask="offered.has(night.performanceId)"
            @act="act"
            @ask="ask"
          />

          <CollapsibleDivider
            v-if="nights.earlier.length"
            v-model:open="showEarlier"
            :label="t('box-office.comps.earlier')"
            :count="nights.earlier.length"
          >
            <div class="space-y-6">
              <BoxOfficeCompsNight
                v-for="night in nights.earlier"
                :key="night.performanceId"
                :night="night"
                :cap="d.cap"
                :busy="busy"
                :direct="direct"
                :can-ask="false"
                @act="act"
              />
            </div>
          </CollapsibleDivider>

          <CollapsibleDivider
            v-if="closed.length"
            v-model:open="showClosed"
            :label="t('box-office.comps.closed')"
            :count="closed.length"
          >
            <RecordList :label="t('box-office.comps.closed')">
              <RecordListItem
                v-for="r in closed"
                :key="r.id"
                icon="i-lucide-gift"
                :name="ticketsFor(r)"
                :description="[when(r), r.reason, how(r)].join(' · ')"
                muted
              >
                <StatusBadge
                  :tone="COMP_TONES[r.state]"
                  :label="t(`box-office.comps.state.${r.state}`)"
                />
              </RecordListItem>
            </RecordList>
          </CollapsibleDivider>
        </div>
      </template>
    </DataBoundary>
    <BoxOfficeCompAskDialog
      v-if="data"
      v-model:open="asking"
      :performances="data.performances"
      :direct="direct"
      :preset="preset"
      @changed="refresh()"
    />
  </PageFrame>
</template>
