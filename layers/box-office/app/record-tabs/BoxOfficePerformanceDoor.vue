<!-- The Door list tab on a performance's page (UI-48): tickets scanned in and people counted in so far,
     and the ways to the night's door list and its scanner. The list itself is a page of its own
     (BO-40), with its search, filters and admitting from a row. -->
<script setup lang="ts">
const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { data, status, error, refresh, facts, links } = await usePerformanceDoor(() => props.recordId)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageSection
      :title="t('box-office.performance-door.title')"
      :description="t('box-office.performance-door.description')"
    >
      <FactStrip :facts="facts" />
      <template
        v-if="links.length"
        #footer
      >
        <UButton
          v-for="(link, index) in links"
          :key="link.to"
          :to="link.to"
          :icon="link.icon"
          :color="index ? 'neutral' : 'primary'"
          :variant="index ? 'outline' : 'solid'"
          :label="link.label"
        />
      </template>
    </PageSection>
  </DataBoundary>
</template>
