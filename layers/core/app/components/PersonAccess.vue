<!-- A person's access in the console: where their access scheme application stands (ID-40) and the
     needs they shared with the welfare lead (ID-39), read only when asked for, each read recorded. -->
<script setup lang="ts">
import type { RefusalView } from '../utils/refusal'

interface Needs { shared: boolean, needs?: { key: string, label: string, note?: string }[], companions?: number }
type Status = 'submitted' | 'more-info' | 'accepted' | 'rejected'
const props = defineProps<{ accountId: string, scheme: { status: Status } | null | undefined, mayScheme: boolean, mayNeeds: boolean }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const SCHEME_TONES = { 'submitted': 'info', 'more-info': 'warning', 'accepted': 'success', 'rejected': 'neutral' } as const
const needs = ref<Needs | null>(null)
const refusal = ref<RefusalView | null>(null)

async function readNeeds() {
  refusal.value = null
  try {
    const path: string = `/api/core/accounts/${encodeURIComponent(props.accountId)}/access-needs`
    needs.value = await $api<Needs>(path, { query: { purpose: 'core.welfare' } })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <PageSection :title="t('core.person.access.title')">
    <RefusalNotice :refusal="refusal" />
    <div
      v-if="mayScheme"
      class="flex flex-wrap items-center gap-3 text-sm"
    >
      <StatusBadge
        v-if="scheme"
        :tone="SCHEME_TONES[scheme.status]"
        :label="t(`core.person.access.status.${scheme.status}`)"
      />
      <span
        v-else
        class="text-muted"
      >{{ t('core.person.access.not-applied') }}</span>
      <UButton
        :to="`/console/people/access-scheme/${encodeURIComponent(accountId)}`"
        color="neutral"
        variant="outline"
        size="sm"
        trailing-icon="i-lucide-arrow-right"
        :label="t('core.person.access.open')"
      />
    </div>
    <template v-if="mayNeeds">
      <UButton
        v-if="!needs"
        color="neutral"
        variant="outline"
        icon="i-lucide-accessibility"
        loading-auto
        :label="t('core.person.access.read')"
        @click="readNeeds"
      />
      <p
        v-else-if="!needs.shared || !needs.needs?.length"
        class="text-sm text-muted"
      >
        {{ t('core.person.access.none') }}
      </p>
      <ul
        v-else
        class="list-disc space-y-1 ps-5 text-sm"
      >
        <li
          v-for="need in needs.needs"
          :key="need.key"
        >
          {{ need.label }}<template v-if="need.note">
            : {{ need.note }}
          </template>
        </li>
        <li v-if="needs.companions">
          {{ t('core.person.access.companions', { count: needs.companions }) }}
        </li>
      </ul>
      <p class="text-xs text-muted">
        {{ t('core.person.access.recorded') }}
      </p>
    </template>
  </PageSection>
</template>
