<!-- A contest's candidates on the election's page (screen 2): ballot names in the order the server
     gives, each manifesto folded under its name so the list stays short to scan. -->
<script setup lang="ts">
import type { Candidate } from '../../shared/views'

defineProps<{ candidates: Candidate[] }>()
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
      <p class="font-medium">
        {{ c.ballotName }}
      </p>
      <details
        v-if="c.manifesto"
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
