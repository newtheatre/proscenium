<!-- Admin > Practice (PM-S9, PM-18): a generated page of settings, every setting whose group is placed
     on core.practice: practice on or off, the idle limit, the scenarios switched off, and whether
     stores copy the theatre's configuration. Each change is audited in the real database. Beneath
     them, the way to try every practice as a trainee would, without a course. -->
<script setup lang="ts">
const { t } = useT()
const route = useRoute()
</script>

<template>
  <PageSettings
    page="core.practice"
    :title="t('core.settings-pages.practice')"
    :highlight="typeof route.query.setting === 'string' ? route.query.setting : undefined"
  >
    <PageSection
      :title="t('core.practice.admin.try-title')"
      :description="t('core.practice.admin.try-description')"
    >
      <template #actions>
        <UButton
          to="/practice"
          color="neutral"
          variant="outline"
          icon="i-lucide-graduation-cap"
          :label="t('core.practice.admin.try')"
        />
      </template>
    </PageSection>
  </PageSettings>
</template>
