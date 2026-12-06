<!-- The people involved in an incident (Front of house specification, part 5, "Incident"), with each
     person's welfare details hidden until Show is pressed. -->
<script setup lang="ts">
export interface IncidentPerson {
  id: string
  accountId: string | null
  name: string | null
  contact: string | null
  involvement: 'affected' | 'witness' | 'helped' | 'other'
  isChild: boolean
  details: string | null
  fromReport: boolean
}

defineProps<{ people: IncidentPerson[], /** Whether a person can still be added. */ open: boolean }>()
const emit = defineEmits<{ add: [] }>()
const { t } = useT()

const shown = ref(new Set<string>())
function toggle(personId: string) {
  const next = new Set(shown.value)
  if (next.has(personId)) next.delete(personId)
  else next.add(personId)
  shown.value = next
}
const describe = (p: IncidentPerson) => [
  t(`front-of-house.involvements.${p.involvement}`),
  p.isChild ? t('front-of-house.incident.child') : null,
  p.contact,
  p.fromReport ? t('front-of-house.incident.named-in-report') : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <PageSection :title="t('front-of-house.incident.people')">
    <template
      v-if="open"
      #actions
    >
      <UButton
        icon="i-lucide-user-plus"
        color="neutral"
        variant="outline"
        :label="t('front-of-house.incident.add-person')"
        @click="emit('add')"
      />
    </template>
    <p
      v-if="!people.length"
      class="text-muted"
    >
      {{ t('front-of-house.incident.no-people') }}
    </p>
    <RecordList
      v-else
      :label="t('front-of-house.incident.people')"
      flush
    >
      <RecordListItem
        v-for="p in people"
        :key="p.id"
        icon="i-lucide-user"
        :name="p.name ?? t('front-of-house.incident.unnamed')"
        :description="describe(p)"
      >
        <UButton
          v-if="p.details"
          color="neutral"
          variant="ghost"
          :label="shown.has(p.id) ? t('front-of-house.incident.hide') : t('front-of-house.incident.show')"
          :aria-expanded="shown.has(p.id)"
          @click="toggle(p.id)"
        />
        <template
          v-if="p.details && shown.has(p.id)"
          #below
        >
          <p class="whitespace-pre-line text-sm">
            {{ p.details }}
          </p>
        </template>
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
