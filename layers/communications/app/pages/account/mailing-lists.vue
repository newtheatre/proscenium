<!-- S12 and S13, Mailing lists in My account (COM-06): a switch for each list on the sides the person
     has, then lists joined signed out with an address now verified here. Members' lists show only to
     members. Stopping every mailing at once is the topic switch on Notifications. -->
<script setup lang="ts">
import type { MyListsView } from '../../../shared/views'

const { t } = useT()
const { data, status, error, refresh } = await useAPI<MyListsView>('/api/communications/mine', { key: 'communications:mine' })
const { busy, isOn, toggle, leaveAddress } = useMyLists()
</script>

<template>
  <PageFrame
    :title="t('communications.mine.title')"
    :description="t('communications.mine.intro')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-8">
        <PageSection
          v-for="group in data!.sides"
          :key="group.side"
          :title="t(`communications.mine.side.${group.side}`)"
        >
          <EmptyState
            v-if="!group.lists.length && !group.addresses.length"
            icon="i-lucide-mail"
            :title="t('communications.mine.none')"
          />
          <RecordList
            v-else
            :label="t(`communications.mine.side.${group.side}`)"
          >
            <RecordListItem
              v-for="line in group.lists"
              :key="line.listId"
              icon="i-lucide-mail"
              :name="line.name"
              :description="(isOn(line) ? line.description : line.wording ?? line.description) ?? undefined"
            >
              <USwitch
                :model-value="isOn(line)"
                :loading="busy === line.listId"
                :disabled="(busy !== null && busy !== line.listId) || (!line.canJoin && !isOn(line))"
                :aria-label="line.name"
                @update:model-value="toggle(line, $event)"
              />
            </RecordListItem>
            <RecordListItem
              v-for="line in group.addresses"
              :key="line.subscriptionId"
              icon="i-lucide-at-sign"
              :name="line.name"
              :description="t('communications.mine.by-address', { address: line.address })"
            >
              <UButton
                variant="outline"
                size="sm"
                :loading="busy === line.subscriptionId"
                :label="t('communications.mine.leave')"
                @click="leaveAddress(line, refresh)"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <p class="text-sm text-muted">
          {{ t('communications.mine.stop-all') }}
          <ULink
            to="/account/notifications"
            class="text-primary underline"
          >
            {{ t('communications.mine.notifications') }}
          </ULink>
        </p>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
