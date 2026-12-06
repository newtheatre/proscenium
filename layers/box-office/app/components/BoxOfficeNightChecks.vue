<!-- The top of a performance's set-up: a warning while its production is unpublished, money still held
     for a cancelled one, links to the run's tickets and the door list, and what is still missing. -->
<script setup lang="ts">
defineProps<{
  performance: { id: string, productionId: string, productionState: string, state: string }
  runUrl: string
  /** Whether it has been on sale, so has a door list. */
  sold: boolean
  folded: boolean
  checks: { id: string, done: boolean, sentence: string, link?: string }[]
}>()
const { t } = useT()
</script>

<template>
  <UAlert
    v-if="performance.productionState !== 'published'"
    color="warning"
    variant="subtle"
    icon="i-lucide-triangle-alert"
    :title="t('box-office.setup.unpublished.title')"
    :description="t('box-office.setup.unpublished.description')"
    :actions="[{ label: t('box-office.setup.unpublished.link'), to: `/console/programme/productions/${encodeURIComponent(performance.productionId)}`, color: 'neutral', variant: 'outline' }]"
  />
  <BoxOfficeHeldMoney
    v-if="performance.state === 'cancelled'"
    :performance-id="performance.id"
  />
  <div class="flex flex-wrap gap-4">
    <ULink
      :to="runUrl"
      class="inline-flex items-center gap-1 text-sm"
    >
      <UIcon name="i-lucide-ticket" />
      {{ t('box-office.setup.run-link') }}
    </ULink>
    <ULink
      v-if="sold"
      :to="`/console/box-office/performances/${encodeURIComponent(performance.id)}/door`"
      class="inline-flex items-center gap-1 text-sm"
    >
      <UIcon name="i-lucide-door-open" />
      {{ t('box-office.door.title') }}
    </ULink>
  </div>
  <p
    v-if="folded"
    class="flex items-center gap-2 text-sm"
  >
    <UIcon
      name="i-lucide-circle-check"
      class="size-4 shrink-0 text-success"
    />
    {{ t('box-office.setup.checklist-done') }}
  </p>
  <RecordChecks
    v-else
    :title="t('box-office.setup.checklist')"
    :checks="checks"
  />
</template>
