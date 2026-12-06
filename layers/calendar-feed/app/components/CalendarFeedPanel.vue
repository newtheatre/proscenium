<!-- The person's private calendar address (C-70, CF1): made the first time it is asked for (at once on
     Your calendar, from a button where the panel sits on another page), subscribed to in one press or
     copied, and replaceable once confirmed, which stops the old address at once. -->
<script setup lang="ts">
const props = defineProps<{
  /** Ask for the address as soon as the panel opens: the page is about nothing else. */
  immediate?: boolean
}>()

const { t } = useT()
const { address, subscribe, google, refusal, show, reset, copy } = useCalendarFeed()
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
    <UButton
      v-if="!address && !immediate"
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar-sync"
      :label="t('calendar-feed.panel.show')"
      loading-auto
      @click="show"
    />
    <USkeleton
      v-else-if="!address && !refusal"
      class="h-24 w-full"
    />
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
        <UFieldGroup class="w-full">
          <UInput
            :model-value="address"
            readonly
          />
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-copy"
            :label="t('calendar-feed.panel.copy')"
            @click="copy"
          />
        </UFieldGroup>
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
