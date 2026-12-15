<!-- The console's card while a festival is on (L1, C4): its name, and the way to control and the day's sheets. -->
<script setup lang="ts">
import type { ControlView } from '../../shared/control'

// The card names the festival itself, so the count the home page passes is not drawn.
defineOptions({ inheritAttrs: false })
const { t } = useT()
const { data } = await useAPI<ControlView>('/api/festival/control/current', { key: 'festival:control' })
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ data?.festival ? t('festival.home-card.today', { name: data.festival.name }) : t('festival.home-card.today-any') }}
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton
        to="/live/festival"
        :label="t('festival.home-card.control')"
        color="neutral"
        variant="outline"
        trailing-icon="i-lucide-arrow-right"
      />
      <UButton
        v-if="data?.festival"
        :to="`/console/festival/${data.festival.id}/sheets`"
        :label="t('festival.home-card.sheets')"
        color="neutral"
        variant="ghost"
      />
    </div>
  </div>
</template>
