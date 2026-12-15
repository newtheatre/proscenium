<!-- CO-14: the room bookings a hire is for, on its schedule. Spaces keeps each booking; a hire with a
     confirmed one can be confirmed (E3). Shown only while a module offers room bookings. -->
<script setup lang="ts">
import type { HireBookingRow } from '../../shared/views'

const props = defineProps<{ engagementId: string, closed?: boolean }>()
const { t } = useT()
const dates = useDates()
const { data, refusal, search, found, searching, link, unlink } = await useHireBookings(() => props.engagementId)
const canManage = computed(() => !!data.value?.canManage && !props.closed)
const linking = ref(false)
const picked = ref<HireBookingRow & { label: string, description: string } | undefined>()
const choices = computed(() => found.value.map(b => ({ ...b, label: `${b.title} · ${b.place}`, description: dates.range(b.startsAt, b.endsAt, 'dateTime') })))
const tried = ref(false)
watch(linking, (now) => {
  if (!now) return
  picked.value = undefined
  tried.value = false
})

const describe = (b: HireBookingRow) => [dates.range(b.startsAt, b.endsAt, 'dateTime'), b.place, t(`companies.hire-bookings.states.${b.state}`)].join(' · ')
const actions = (b: HireBookingRow) => [[{ label: t('companies.hire-bookings.unlink'), icon: 'i-lucide-unlink', onSelect: () => unlink(b) }]]
async function save() {
  tried.value = true
  if (picked.value && await link(picked.value)) linking.value = false
}
</script>

<template>
  <PageSection
    v-if="data?.inUse"
    :title="t('companies.hire-bookings.title')"
    :description="t('companies.hire-bookings.description')"
  >
    <template
      v-if="canManage"
      #actions
    >
      <UButton
        :label="t('companies.hire-bookings.link')"
        icon="i-lucide-link"
        color="neutral"
        variant="outline"
        @click="linking = true"
      />
    </template>
    <RefusalNotice
      v-if="!linking"
      :refusal="refusal"
    />
    <EmptyState
      v-if="!data.bookings.length"
      :title="t('companies.hire-bookings.empty')"
      :description="t('companies.hire-bookings.empty-description')"
      icon="i-lucide-door-open"
    />
    <RecordList
      v-else
      :label="t('companies.hire-bookings.title')"
      flush
    >
      <RecordListItem
        v-for="b in data.bookings"
        :key="b.bookingId"
        :name="b.title"
        :description="describe(b)"
      >
        <RowActions
          v-if="canManage"
          :items="actions(b)"
          :label="t('companies.hire-bookings.actions', { title: b.title })"
        />
      </RecordListItem>
    </RecordList>
    <UModal
      v-model:open="linking"
      :title="t('companies.hire-bookings.link')"
      :description="t('companies.hire-bookings.link-description')"
    >
      <template #body>
        <div class="space-y-4">
          <RefusalNotice :refusal="refusal" />
          <UFormField
            :label="t('companies.hire-bookings.booking')"
            :error="tried && !picked ? t('companies.hire-bookings.needed') : undefined"
          >
            <UInputMenu
              v-model="picked"
              v-model:search-term="search"
              :items="choices"
              :loading="searching"
              ignore-filter
              :placeholder="t('companies.hire-bookings.search')"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <UButton
          :label="t('companies.hire-bookings.link-button')"
          loading-auto
          @click="save"
        />
      </template>
    </UModal>
  </PageSection>
</template>
