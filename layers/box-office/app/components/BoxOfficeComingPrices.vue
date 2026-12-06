<!-- Price changes set for later, under their own heading, in words, each with Cancel; a section is
     named only where there is more than one. Shared by the production's Tickets tab and a night's set-up. -->
<script setup lang="ts">
export interface ComingPrice { bandId: string, ticketTypeId: string, amountMinor: number | null, inherits?: boolean, from: number }

const props = defineProps<{
  coming: ComingPrice[]
  sectioned: boolean
  sections: { id: string, name: string }[]
  types: { id: string, name: string }[]
  cancel: (change: ComingPrice) => Promise<unknown>
}>()
const { t } = useT()
const { dateTime } = useDates()
const { money } = await useMoney()

const typeName = (typeId: string) => props.types.find(type => type.id === typeId)?.name ?? ''
const sectionName = (bandId: string) => props.sections.find(s => s.id === bandId)?.name ?? ''
function becomes(s: ComingPrice): string {
  if (s.inherits) return t('box-office.setup.prices.coming.inherits')
  return s.amountMinor === null ? t('box-office.setup.prices.coming.unsold') : money(s.amountMinor)
}
const line = (s: ComingPrice) => props.sectioned
  ? t('box-office.setup.prices.coming.line', { band: sectionName(s.bandId), type: typeName(s.ticketTypeId), becomes: becomes(s), when: dateTime(s.from) })
  : t('box-office.setup.prices.coming.line-whole', { type: typeName(s.ticketTypeId), becomes: becomes(s), when: dateTime(s.from) })
const cancelLabel = (s: ComingPrice) => props.sectioned
  ? t('box-office.setup.prices.coming.cancel-label', { type: typeName(s.ticketTypeId), band: sectionName(s.bandId), when: dateTime(s.from) })
  : t('box-office.setup.prices.coming.cancel-label-whole', { type: typeName(s.ticketTypeId), when: dateTime(s.from) })
</script>

<template>
  <FieldGroup :title="t('box-office.setup.prices.coming.title')">
    <RecordList
      :label="t('box-office.setup.prices.coming.title')"
      flush
    >
      <RecordListItem
        v-for="s in coming"
        :key="`${s.bandId} ${s.ticketTypeId} ${s.from}`"
        :name="line(s)"
      >
        <UButton
          color="neutral"
          variant="link"
          icon="i-lucide-x"
          loading-auto
          :label="t('box-office.setup.prices.coming.cancel')"
          :aria-label="cancelLabel(s)"
          @click="cancel(s)"
        />
      </RecordListItem>
    </RecordList>
  </FieldGroup>
</template>
