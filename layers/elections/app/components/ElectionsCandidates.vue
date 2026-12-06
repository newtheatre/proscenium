<!-- A contest's candidates on the election's page (screen 2): ballot names in the order the server
     gives, with a photo where there is one, each manifesto folded under its name so the list stays short
     (or shown in full where the list is itself folded away, as on the ballot paper). -->
<script setup lang="ts">
import type { Candidate } from '../../shared/views'

defineProps<{ candidates: Candidate[], unfolded?: boolean }>()
const { t } = useT()
</script>

<template>
  <ul
    v-if="candidates.length"
    class="space-y-3"
    :aria-label="t('elections.page.candidates')"
  >
    <li
      v-for="c in candidates"
      :key="c.id"
    >
      <div class="flex items-center gap-3">
        <UAvatar
          v-if="c.photo"
          :src="c.photo"
          :alt="t('elections.photo.alt', { name: c.ballotName })"
          size="xl"
        />
        <p class="font-medium">
          {{ c.ballotName }}
        </p>
      </div>
      <p
        v-if="c.manifesto && unfolded"
        class="mt-1 text-sm whitespace-pre-line"
      >
        {{ c.manifesto }}
      </p>
      <details
        v-else-if="c.manifesto"
        class="mt-1"
      >
        <summary class="cursor-pointer text-sm text-muted">
          {{ t('elections.page.manifesto', { name: c.ballotName }) }}
        </summary>
        <p class="mt-2 text-sm whitespace-pre-line">
          {{ c.manifesto }}
        </p>
      </details>
    </li>
  </ul>
  <p
    v-else
    class="text-sm text-muted"
  >
    {{ t('elections.page.no-candidates') }}
  </p>
</template>
