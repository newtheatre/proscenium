<!-- S4: a production's page thanks the active sponsors who cover it (FR-33). -->
<script setup lang="ts">
import type { PublicSponsor } from '../composables/useSponsorshipText'

const props = defineProps<{ id: string }>()
const { t } = useT()
const { data } = await useAPI<{ sponsors: PublicSponsor[] }>(() => `/api/fundraising/productions/${props.id}/sponsors`, { key: `fundraising:production-sponsors:${props.id}` })
</script>

<template>
  <section
    v-if="data?.sponsors.length"
    aria-labelledby="sponsors-heading"
    class="space-y-3"
  >
    <h2
      id="sponsors-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('fundraising.sponsors.production-heading') }}
    </h2>
    <FundraisingSponsorList :sponsors="data.sponsors" />
  </section>
</template>
