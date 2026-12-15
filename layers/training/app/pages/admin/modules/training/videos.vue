<!-- Training's Videos tab (part 6): the Stream account and the upload settings, the Stream token in
     the shared keys form (never a Worker secret), and the minutes the account stores (VD9). -->
<script setup lang="ts">
interface Usage { state: 'not-set-up' | 'unreachable' | 'read', minutes: number | null, videos: number | null }

const { t } = useT()
const route = useRoute()
const highlight = computed(() => typeof route.query.setting === 'string' ? route.query.setting : undefined)
const { data, status, error, refresh } = await useAPI<Usage>('/api/training/videos/usage', { key: 'training:video-usage' })
</script>

<template>
  <PageFrame
    :title="t('training.navigation.videos.label')"
    :description="t('training.videos-page.help')"
    width="reading"
  >
    <SettingsSections
      screen="/admin/modules/training/videos"
      :highlight="highlight"
      @saved="refresh()"
    />
    <KeysCard
      class="mt-6"
      :names="['TRAINING_STREAM_TOKEN']"
      @saved="refresh()"
    />
    <PageSection
      class="mt-6"
      :title="t('training.videos-page.stored.title')"
    >
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <template #default="{ data: usage }">
          <p class="text-sm text-muted">
            {{ usage.state === 'read'
              ? t('training.videos-page.stored.read', { minutes: usage.minutes ?? 0, videos: usage.videos ?? 0 })
              : t(`training.videos-page.stored.${usage.state}`) }}
          </p>
        </template>
      </DataBoundary>
    </PageSection>
  </PageFrame>
</template>
