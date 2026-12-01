<!-- The person's private calendar address (C-70, CF1): made the first time it is asked for, copied
     from a read-only box, and replaceable once confirmed, which stops the old address at once. -->
<script setup lang="ts">
const { t } = useT()
const { address, refusal, show, reset, copy } = useCalendarFeed()
</script>

<template>
  <div class="space-y-3">
    <p class="text-sm text-muted">
      {{ t('calendar-feed.panel.description') }}
    </p>
    <RefusalNotice :refusal="refusal" />
    <UButton
      v-if="!address"
      color="neutral"
      variant="outline"
      icon="i-lucide-calendar-sync"
      :label="t('calendar-feed.panel.show')"
      loading-auto
      @click="show"
    />
    <template v-else>
      <UFieldGroup class="w-full">
        <UInput
          :model-value="address"
          readonly
          :aria-label="t('calendar-feed.panel.address')"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-copy"
          :label="t('calendar-feed.panel.copy')"
          @click="copy"
        />
      </UFieldGroup>
      <UButton
        color="neutral"
        variant="link"
        :label="t('calendar-feed.panel.reset')"
        loading-auto
        @click="reset"
      />
    </template>
  </div>
</template>
