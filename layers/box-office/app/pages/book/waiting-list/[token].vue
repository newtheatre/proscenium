<!-- A place on a waiting list, from the link in its joining email: where it stands, and leaving.
     Opening the link changes nothing, since mail scanners open links too; leaving takes a press. -->
<script setup lang="ts">
definePageMeta({ key: 'box-office-waiting-place' })
const { t } = useT()
const { dateTime } = useDates()
const route = useRoute()
useSeoMeta({ title: () => t('box-office.waiting.place.title'), robots: 'noindex' })

const { place, missing, refusal, load, leave } = useWaitingPlace(() => String(route.params.token))
onMounted(load)
</script>

<template>
  <PageFrame
    :title="t('box-office.waiting.place.title')"
    width="reading"
  >
    <div class="space-y-6">
      <EmptyState
        v-if="missing"
        icon="i-lucide-link-2-off"
        :title="t('box-office.waiting.place.missing')"
      />
      <PageSection
        v-else-if="place"
        :title="place.show"
        :description="dateTime(place.startsAt)"
      >
        <p role="status">
          {{ t(`box-office.waiting.place.state.${place.state}`, { count: place.seats }) }}
        </p>
        <RefusalNotice :refusal="refusal" />
        <UButton
          v-if="place.state === 'waiting' || place.state === 'offered'"
          color="neutral"
          variant="outline"
          loading-auto
          :label="t('box-office.waiting.place.leave')"
          @click="leave"
        />
      </PageSection>
    </div>
  </PageFrame>
</template>
