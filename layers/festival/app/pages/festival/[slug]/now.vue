<!-- What is on now and next across a festival's venues (P3, FE-03). -->
<script setup lang="ts">
const { t } = useT()
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const { home, showPath } = await usePublicFestival(slug)

useSeoMeta({ title: () => `${t('festival.public.now.title')} · ${home.value.name}` })
</script>

<template>
  <PageFrame
    :title="t('festival.public.now.title')"
    :trail="[{ label: home.name, to: `/festival/${home.slug}` }]"
    width="full"
  >
    <FestivalPublicNotes
      :preview="home.preview"
      :time-zone="home.timeZone"
    />
    <FestivalDayNav
      :slug="home.slug"
      :days="home.days"
    />
    <FestivalNowNext
      :slug="home.slug"
      :show-path="showPath"
    />
  </PageFrame>
</template>
