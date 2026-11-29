<!-- A festival's home (P1, FE-11): its name, dates and days, what is on now and next while it runs,
     and the visitor information. Before announcement only previewers see it, with a banner (TT-1). -->
<script setup lang="ts">
const { t } = useT()
const { span, dayNamed } = useDates()
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const { home, showPath } = await usePublicFestival(slug)

useSeoMeta({ title: () => home.value.name, description: () => markdownText(home.value.info) || undefined })
</script>

<template>
  <PageFrame
    :title="home.name"
    :description="span(home.startsOn, home.endsOn)"
    width="full"
  >
    <FestivalPublicNotes
      :preview="home.preview"
      :time-zone="home.timeZone"
    />
    <div class="mb-6 flex flex-wrap gap-2">
      <UButton
        v-if="home.opensOn"
        :to="`/festival/${home.slug}/${home.opensOn}`"
        :label="t('festival.public.see-timetable')"
        icon="i-lucide-calendar-days"
      />
      <UButton
        :to="`/festival/${home.slug}/plan`"
        :label="t('festival.public.my-plan')"
        icon="i-lucide-star"
        color="neutral"
        variant="outline"
      />
      <UButton
        v-if="home.state === 'announced'"
        :to="`/festival/${home.slug}.ics`"
        external
        :label="t('festival.public.calendar')"
        icon="i-lucide-calendar-plus"
        color="neutral"
        variant="outline"
      />
    </div>
    <div class="space-y-8">
      <PageSection
        v-if="home.running"
        :title="t('festival.public.now.title')"
      >
        <FestivalNowNext
          :slug="home.slug"
          :show-path="showPath"
        />
      </PageSection>
      <PageSection :title="t('festival.public.days')">
        <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <li
            v-for="d in home.days"
            :key="d.operatingDay"
          >
            <NuxtLink
              :to="`/festival/${home.slug}/${d.operatingDay}`"
              class="block rounded-md border border-default p-3 hover:bg-elevated"
            >
              <span class="block font-medium">{{ d.label ?? dayNamed(d.operatingDay) }}</span>
              <span
                v-if="d.label"
                class="block text-sm text-muted"
              >{{ dayNamed(d.operatingDay) }}</span>
              <span
                v-if="d.note"
                class="block text-sm"
              >{{ d.note }}</span>
            </NuxtLink>
          </li>
        </ul>
      </PageSection>
      <PageSection
        v-if="home.info"
        :title="t('festival.public.info')"
      >
        <MarkdownText
          :text="home.info"
          class="max-w-3xl"
        />
      </PageSection>
    </div>
  </PageFrame>
</template>
