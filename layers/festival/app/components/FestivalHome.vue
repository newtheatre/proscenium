<!-- A festival's home (P1, FE-11), drawn at /festival/<slug> and, on a festival site, at / (P8): its
     name, dates and days (today's marked), what is on now and next while it runs, the visitor information and the map. -->
<script setup lang="ts">
const props = defineProps<{ slug: string, dayLink?: (day: string) => string }>()
const { t } = useT()
const { span, dayNamed } = useDates()
const { home, showPath } = await usePublicFestival(() => props.slug)
const dayAt = (day: string) => props.dayLink?.(day) ?? `/festival/${home.value.slug}/${day}`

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
        :to="dayAt(home.opensOn)"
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
              :to="dayAt(d.operatingDay)"
              class="block rounded-md border border-default p-3 hover:bg-elevated"
            >
              <span class="flex items-center justify-between gap-2 font-medium">
                {{ d.label ?? dayNamed(d.operatingDay) }}
                <UBadge
                  v-if="home.running && d.operatingDay === home.opensOn"
                  :label="t('festival.public.today')"
                  variant="subtle"
                />
              </span>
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
      <PageSection
        v-if="home.map"
        :title="t('festival.map.title')"
      >
        <FestivalMapImage :map="home.map" />
      </PageSection>
    </div>
  </PageFrame>
</template>
