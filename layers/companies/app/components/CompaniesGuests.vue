<!-- An engagement's guest places by performance (CO-27, CO-28), for the box office on the engagement's
     Guests tab and for the company's contacts on Your engagement. -->
<script setup lang="ts">
import type { AllocationRow, GuestRow } from '../../shared/views'

const props = defineProps<{ engagementId: string }>()
const { t } = useT()
const dates = useDates()
const { offer } = useUndo()
const { data, status, error, refresh, refusal, open, withdraw, phase } = await useGuestPlaces(() => props.engagementId)
const naming = ref<AllocationRow | null>(null)
const dialog = ref(false)

const left = (a: AllocationRow) => a.places - a.named
const canName = (a: AllocationRow) => !!data.value?.canName && !!data.value.issuer && open(a) && left(a) > 0
const describe = (a: AllocationRow) => [
  t('companies.guests.count', { named: a.named, places: a.places }),
  { due: () => t('companies.guests.due', { when: dates.dateTime(a.namesDueAt) }), passed: () => t('companies.guests.deadline-passed'), released: () => t('companies.guests.states.released') }[phase(a)](),
].join(' · ')
const guestActions = (a: AllocationRow, g: GuestRow) => data.value?.canName && open(a)
  ? [[{ label: t('companies.guests.withdraw'), icon: 'i-lucide-user-x', color: 'error' as const, onSelect: () => withdraw(g) }]]
  : []
function name(a: AllocationRow) {
  naming.value = a
  dialog.value = true
}
function named(message: string) {
  void refresh()
  offer(message)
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
      :title="t('companies.guests.title')"
      :description="t('companies.guests.description')"
    >
      <div class="space-y-4">
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-if="!data.issuer && data.allocations.length"
          color="neutral"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('companies.guests.no-issuer')"
        />
        <EmptyState
          v-if="!data.allocations.length"
          :title="t('companies.guests.empty')"
          :description="t('companies.guests.empty-description')"
          icon="i-lucide-ticket"
        />
        <RecordList
          v-else
          :label="t('companies.guests.title')"
        >
          <RecordListItem
            v-for="a in data.allocations"
            :key="a.id"
            :name="dates.dateTime(a.startsAt)"
            :description="describe(a)"
            align="start"
          >
            <template #below>
              <ul
                v-if="a.guests.length"
                class="mt-2 space-y-1"
              >
                <li
                  v-for="g in a.guests"
                  :key="g.id"
                  class="flex items-center justify-between gap-2"
                >
                  <span>{{ g.places > 1 ? t('companies.guests.with-places', { name: g.name, places: g.places }) : g.name }}</span>
                  <RowActions
                    v-if="guestActions(a, g).length"
                    :items="guestActions(a, g)"
                    :label="t('companies.guests.actions', { name: g.name })"
                    size="xs"
                  />
                </li>
              </ul>
            </template>
            <UButton
              v-if="canName(a)"
              :label="t('companies.guests.name-button')"
              icon="i-lucide-user-plus"
              color="neutral"
              variant="outline"
              size="sm"
              @click="name(a)"
            />
          </RecordListItem>
        </RecordList>
      </div>
      <CompaniesGuestDialog
        v-if="naming"
        v-model:open="dialog"
        :allocation-id="naming.id"
        :left="left(naming)"
        :when="dates.dateTime(naming.startsAt)"
        @named="named"
      />
    </PageSection>
  </DataBoundary>
</template>
