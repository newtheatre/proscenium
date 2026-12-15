<!-- Scheduled exports under the past exports (S8, IE-30): each with its cadence, address and next
     date, and Pause, Resume or Delete for whoever manages exports. -->
<script setup lang="ts">
import { useExportSchedules } from '../composables/useExportSchedules'

defineProps<{ profiles: { id: string, name: string }[] }>()
const { t } = useT()
const { confirm } = useConfirm()
const { data, refresh, words, act } = useExportSchedules()
const making = ref(false)

async function remove(s: NonNullable<typeof data.value>['schedules'][number]) {
  if (await confirm({ verb: t('invoicing.screens.schedules.delete'), thing: s.profileName, consequence: t('invoicing.screens.schedules.delete-consequence') })) await act(s, 'delete')
}
</script>

<template>
  <PageSection
    :title="t('invoicing.screens.schedules.title')"
    :description="t('invoicing.screens.schedules.help')"
  >
    <template
      v-if="data?.canManage && profiles.length"
      #actions
    >
      <UButton
        :label="t('invoicing.screens.schedules.new')"
        icon="i-lucide-calendar-plus"
        color="neutral"
        variant="outline"
        @click="making = true"
      />
    </template>
    <p
      v-if="!data?.schedules.length"
      class="text-sm text-muted"
    >
      {{ t('invoicing.screens.schedules.none') }}
    </p>
    <RecordList
      v-else
      :label="t('invoicing.screens.schedules.title')"
      flush
    >
      <RecordListItem
        v-for="s in data.schedules"
        :key="s.id"
        icon="i-lucide-calendar-clock"
        :name="s.profileName"
        :description="words(s)"
      >
        <StatusBadge
          v-if="s.paused"
          tone="warning"
          :label="t('invoicing.screens.schedules.paused')"
        />
        <StatusBadge
          v-else-if="!s.onlyClosed"
          tone="neutral"
          :label="t('invoicing.screens.schedules.sends-open')"
        />
        <RowActions
          v-if="data.canManage"
          :label="t('invoicing.screens.schedules.actions', { name: s.profileName })"
          :items="[
            s.paused
              ? { label: t('invoicing.screens.schedules.resume'), icon: 'i-lucide-play', onSelect: () => act(s, 'resume') }
              : { label: t('invoicing.screens.schedules.pause'), icon: 'i-lucide-pause', onSelect: () => act(s, 'pause') },
            { label: t('invoicing.screens.schedules.delete'), icon: 'i-lucide-trash-2', onSelect: () => remove(s) },
          ]"
        />
      </RecordListItem>
    </RecordList>
    <InvoicingScheduleDialog
      v-model:open="making"
      :profiles="profiles"
      @made="refresh()"
    />
  </PageSection>
</template>
