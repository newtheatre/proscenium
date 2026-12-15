<!-- The open schemes for a theatre's own pages (MEM-10): ::membership-schemes in a content file.
     `schemes` takes keys split by commas to show those alone; fees="false" leaves the prices out. -->
<script setup lang="ts">
import type { OfferedScheme } from '../utils/membership-join'

const props = defineProps<{ schemes?: string, fees?: string }>()
const { t } = useT()
const { money: moneyText } = useMoneyText()
const { data } = await useAPI<{ schemes: OfferedScheme[] }>('/api/membership/schemes', { key: 'membership:offered' })
const shown = computed(() => chosenSchemes(data.value?.schemes ?? [], props.schemes))
const withFees = computed(() => props.fees !== 'false')
const terms = (s: OfferedScheme) => withFees.value ? schemeTerms(s, { money: f => moneyText(f.amountMinor, f.currency), free: t('membership.screens.mine.free'), noEnd: t('membership.screens.mine.no-end') }) : ''
</script>

<template>
  <RecordList
    v-if="shown.length"
    :label="t('membership.public.schemes')"
    class="not-prose"
  >
    <RecordListItem
      v-for="s in shown"
      :key="s.id"
      :name="s.name"
    >
      <template #description>
        <MarkdownText
          v-if="s.summary"
          :text="s.summary"
          inline
        /><template v-if="s.summary && terms(s)">
          ·
        </template>{{ terms(s) }}
      </template>
      <span
        v-if="s.joinMode === 'staff-only'"
        class="text-sm text-muted"
      >{{ t('membership.screens.mine.staff-only') }}</span>
      <span
        v-else-if="!s.online"
        class="text-sm text-muted"
      >{{ t('membership.screens.mine.not-online') }}</span>
      <!-- Solid, unlike My membership's: a page that lists schemes is there to get people to join. -->
      <UButton
        v-else
        :label="t(s.applicationForm ? 'membership.screens.mine.apply' : 'membership.screens.mine.join')"
        :aria-label="t(s.applicationForm ? 'membership.screens.mine.apply-scheme' : 'membership.screens.mine.join-scheme', { scheme: s.name })"
        :to="`/join/${s.key}`"
      />
    </RecordListItem>
  </RecordList>
</template>
