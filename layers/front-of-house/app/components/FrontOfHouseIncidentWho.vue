<!-- Who was involved in an incident being reported (IN-1), one at a time: someone working the
     performance, found by search, or anyone else by name. Without a performance there is no one to
     search, so `crew` is null and only a name can be given. -->
<script setup lang="ts">
export type Involvement = 'affected' | 'witness' | 'helped' | 'other'
export interface NamedPerson { key: string, accountId: string | null, name: string, contact: string | null, involvement: Involvement }

const props = defineProps<{ /** The search for people working the performance, when there is one. */ crew: string | null }>()
const people = defineModel<NamedPerson[]>({ required: true })
const { t } = useT()

const involvements = computed(() => (['affected', 'witness', 'helped', 'other'] as const).map(value => ({ value, label: t(`front-of-house.involvements.${value}`) })))
const sources = computed(() => [
  { value: 'system', label: t('front-of-house.live.incident.who-system') },
  { value: 'other', label: t('front-of-house.live.incident.who-other') },
])
const blank = () => ({ source: (props.crew ? 'system' : 'other') as 'system' | 'other', accountId: undefined as string | undefined, label: '', name: '', contact: '', involvement: 'affected' as Involvement })
const person = ref(blank())
const unnamed = ref(false)
const adding = ref(false)
const picked = computed(() => people.value.flatMap(p => p.accountId ? [p.accountId] : []))
watch(() => [person.value.source, person.value.accountId, person.value.name], () => { unnamed.value = false })

function add() {
  const p = person.value
  const name = p.source === 'system' ? p.label : p.name.trim()
  if (p.source === 'system' ? !p.accountId : !name) {
    unnamed.value = true
    return
  }
  people.value = [...people.value, {
    key: crypto.randomUUID(),
    accountId: p.source === 'system' ? p.accountId! : null,
    name,
    contact: p.source === 'other' ? p.contact.trim() || null : null,
    involvement: p.involvement,
  }]
  person.value = { ...blank(), source: p.source }
  unnamed.value = false
  adding.value = false
}
const remove = (key: string) => { people.value = people.value.filter(p => p.key !== key) }
// Someone filled in but not yet added is added on the way, rather than lost, when the report is sent.
defineExpose({ addPending: () => { if (person.value.accountId || person.value.name.trim()) add() } })
</script>

<template>
  <PageSection
    :title="t('front-of-house.live.incident.section-who')"
    :description="t('front-of-house.live.incident.who-help')"
  >
    <div class="space-y-4">
      <RecordList
        v-if="people.length"
        :label="t('front-of-house.live.incident.who-list')"
      >
        <RecordListItem
          v-for="p in people"
          :key="p.key"
          icon="i-lucide-user"
          :name="p.name"
          :description="[t(`front-of-house.involvements.${p.involvement}`), p.contact].filter(Boolean).join(' · ')"
        >
          <IconButton
            icon="i-lucide-x"
            size="lg"
            :label="t('front-of-house.live.incident.who-remove', { name: p.name })"
            @click="remove(p.key)"
          />
        </RecordListItem>
      </RecordList>
      <UButton
        v-if="!adding"
        color="neutral"
        variant="outline"
        size="xl"
        block
        icon="i-lucide-user-plus"
        :label="t(people.length ? 'front-of-house.live.incident.who-another' : 'front-of-house.live.incident.who-start')"
        @click="adding = true"
      />
      <FieldGroup
        v-else
        :title="t(people.length ? 'front-of-house.live.incident.who-another' : 'front-of-house.live.incident.who-start')"
        :first="!people.length"
      >
        <URadioGroup
          v-if="crew"
          v-model="person.source"
          :items="sources"
          orientation="horizontal"
          size="xl"
          variant="card"
          :aria-label="t('front-of-house.live.incident.who-source')"
        />
        <UFormField
          v-if="crew && person.source === 'system'"
          :label="t('front-of-house.live.incident.who-person')"
          :error="unnamed ? t('front-of-house.live.incident.who-choose') : undefined"
        >
          <PersonPicker
            v-model="person.accountId"
            :endpoint="crew"
            :exclude="picked"
            size="xl"
            @picked="p => person.label = p?.label ?? ''"
          />
        </UFormField>
        <template v-else>
          <UFormField
            :label="t('front-of-house.live.incident.who-name')"
            :error="unnamed ? t('front-of-house.live.incident.who-name-needed') : undefined"
          >
            <UInput
              v-model="person.name"
              :maxlength="120"
              size="xl"
            />
          </UFormField>
          <UFormField
            :label="t('front-of-house.live.incident.who-contact')"
            :help="t('front-of-house.live.incident.who-contact-help')"
          >
            <UInput
              v-model="person.contact"
              :maxlength="200"
              size="xl"
            />
          </UFormField>
        </template>
        <UFormField :label="t('front-of-house.live.incident.who-involvement')">
          <URadioGroup
            v-model="person.involvement"
            :items="involvements"
            size="xl"
            variant="card"
          />
        </UFormField>
        <UButton
          color="neutral"
          variant="outline"
          size="xl"
          block
          icon="i-lucide-user-plus"
          :label="t('front-of-house.live.incident.who-add')"
          @click="add"
        />
      </FieldGroup>
    </div>
  </PageSection>
</template>
