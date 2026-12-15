<!-- The person's private calendar address (C-70, CF1): made the first time it is asked for (at once on
     Your calendar, from a button where the panel sits on another page), subscribed to in one press or
     copied, and replaceable once confirmed, which stops the old address at once. -->
<script setup lang="ts">
const props = defineProps<{
  /** Ask for the address as soon as the panel opens: the page is about nothing else. */
  immediate?: boolean
}>()

const { t } = useT()
const { address, subscribe, google, refusal, show, reset } = useCalendarFeed()
onMounted(() => {
  if (props.immediate) void show()
})
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm text-muted">
      {{ t('calendar-feed.panel.description') }}
    </p>
    <RefusalNotice :refusal="refusal" />
    <!-- Also after a refusal on Your calendar, which asks at once and would otherwise leave no way to try again. -->
    <UButton
      v-if="!address && (!immediate || refusal)"
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar-sync"
      :label="t('calendar-feed.panel.show')"
      loading-auto
      @click="show"
    />
    <div
      v-else-if="!address"
      class="space-y-4"
      aria-hidden="true"
    >
      <div class="flex flex-wrap gap-2">
        <USkeleton class="h-8 w-52" />
        <USkeleton class="h-8 w-48" />
      </div>
      <USkeleton class="h-8 w-full" />
    </div>
    <template v-else-if="address">
      <div class="flex flex-wrap gap-2">
        <UButton
          :to="subscribe ?? undefined"
          external
          icon="i-lucide-calendar-plus"
          :label="t('calendar-feed.panel.subscribe')"
        />
        <UButton
          :to="google ?? undefined"
          target="_blank"
          color="neutral"
          variant="outline"
          trailing-icon="i-lucide-external-link"
          :label="t('calendar-feed.panel.google')"
        />
      </div>
      <UFormField
        :label="t('calendar-feed.panel.address')"
        :help="t('calendar-feed.panel.copy-help')"
      >
        <CopyField :value="address" />
      </UFormField>
      <UButton
        color="neutral"
        variant="link"
        class="px-0"
        :label="t('calendar-feed.panel.reset')"
        loading-auto
        @click="reset"
      />
    </template>
  </div>
</template>
