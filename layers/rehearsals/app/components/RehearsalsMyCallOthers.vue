<!-- Who else is called (screen M2; rule V2): the others on the call, with their own times where they
     differ from the call's; nothing while the team sees only its own calls. -->
<script setup lang="ts">
import type { MyCall, OtherCalled } from '../../shared/mine'

const props = defineProps<{ call: MyCall }>()
const { t } = useT()
const { time } = useDates()
const { data } = await useAPI<{ others: OtherCalled[] | null }>(() => `/api/rehearsals/me/calls/${encodeURIComponent(props.call.id)}/others`, { key: `rehearsals:others:${props.call.id}` })
const others = computed(() => data.value?.others ?? [])
const own = (o: OtherCalled) => o.fromAt || o.untilAt
  ? t('rehearsals.mine.when', { from: time(o.fromAt ?? props.call.startsAt), to: time(o.untilAt ?? props.call.endsAt) })
  : undefined
</script>

<template>
  <PageSection
    v-if="others.length"
    :title="t('rehearsals.mine.others')"
  >
    <RecordList
      :label="t('rehearsals.mine.others')"
      flush
    >
      <RecordListItem
        v-for="(o, i) in others"
        :key="i"
        :name="o.name"
        :description="own(o)"
      />
    </RecordList>
  </PageSection>
</template>
