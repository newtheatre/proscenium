<!-- Screen 6, rules N2 and W7: the entry's people. A contact is told about its slots unless told is
     off; a member only counts when the board looks for somebody in two places. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { EntryDetail } from '../../shared/entry'
import { PERSON_ROLES } from '../../shared/plans'
import type { PersonRole } from '../../shared/plans'

type Person = EntryDetail['people'][number]
const props = defineProps<{ entryId: string, people: Person[], manage: boolean }>()
const emit = defineEmits<{ save: [people: Omit<Person, 'name'>[], done: string] }>()
const { t } = useT()
// PP-40: who the proposal named with an address no account has verified, from the proposal's own read.
const { data: proposal } = await useAPI<{ unmatched?: { name: string, reason: 'no-account' | 'unconfirmed' }[] }>(() => `/api/programme-planning/entries/${encodeURIComponent(props.entryId)}/proposal`, {
  key: `programme-planning:proposal:${props.entryId}`,
  default: () => ({ unmatched: [] }),
})
const unmatched = computed(() => proposal.value?.unmatched ?? [])
const adding = ref(false)
const form = ref<{ accountId: string | undefined, role: PersonRole, told: boolean }>({ accountId: undefined, role: 'contact', told: true })
const roles = computed(() => PERSON_ROLES.map(value => ({ value, label: t(`programme-planning.people.role.${value}`) })))
const kept = (except?: string) => props.people.filter(p => p.accountId !== except).map(({ accountId, role, told }) => ({ accountId, role, told }))
const nameOf = (p: Person) => p.name ?? t('programme-planning.people.no-name')
const words = (p: Person) => p.role === 'member' ? t('programme-planning.people.role.member') : t(p.told ? 'programme-planning.people.told' : 'programme-planning.people.not-told')

function open() {
  form.value = { accountId: undefined, role: 'contact', told: true }
  adding.value = true
}
function add() {
  if (!form.value.accountId) return
  const { accountId, role } = form.value
  emit('save', [...kept(), { accountId, role, told: role === 'contact' && form.value.told }], t('programme-planning.people.added'))
  adding.value = false
}
function actions(p: Person): DropdownMenuItem[] {
  const remove = { label: t('programme-planning.people.remove'), icon: 'i-lucide-user-minus', color: 'error' as const, onSelect: () => emit('save', kept(p.accountId), t('programme-planning.people.removed', { name: nameOf(p) })) }
  if (p.role !== 'contact') return [remove]
  const toggle = { accountId: p.accountId, role: p.role, told: !p.told }
  return [{ label: t(p.told ? 'programme-planning.people.stop-telling' : 'programme-planning.people.start-telling'), icon: p.told ? 'i-lucide-bell-off' : 'i-lucide-bell', onSelect: () => emit('save', [...kept(p.accountId), toggle], t('programme-planning.people.saved')) }, remove]
}
</script>

<template>
  <PageSection
    :title="t('programme-planning.people.title')"
    :description="t('programme-planning.people.description')"
  >
    <template
      v-if="manage"
      #actions
    >
      <UButton
        :label="t('programme-planning.people.add')"
        icon="i-lucide-user-plus"
        color="neutral"
        variant="outline"
        size="sm"
        @click="open"
      />
    </template>
    <p
      v-if="!people.length"
      class="text-sm text-muted"
    >
      {{ t('programme-planning.people.none') }}
    </p>
    <RecordList
      v-else
      flush
      :label="t('programme-planning.people.title')"
    >
      <RecordListItem
        v-for="p in people"
        :key="p.accountId"
        :name="nameOf(p)"
        :description="words(p)"
        icon="i-lucide-user"
      >
        <RowActions
          v-if="manage"
          :items="actions(p)"
          :label="t('programme-planning.people.actions', { name: nameOf(p) })"
        />
      </RecordListItem>
    </RecordList>
    <ul
      v-if="unmatched.length"
      class="mt-3 space-y-1 text-sm text-muted"
    >
      <li
        v-for="u in unmatched"
        :key="u.name"
      >
        <UIcon
          name="i-lucide-user-x"
          class="align-middle"
        />
        {{ t(`programme-planning.people.unmatched.${u.reason}`, { name: u.name }) }}
      </li>
    </ul>
    <UModal
      v-model:open="adding"
      :title="t('programme-planning.people.add-title')"
    >
      <template #body>
        <UForm
          id="programme-planning-person"
          :state="form"
          :validate="() => needs({ accountId: form.accountId })"
          class="space-y-4"
          novalidate
          @submit="add"
        >
          <UFormField
            name="accountId"
            :label="t('programme-planning.people.person')"
          >
            <PersonPicker
              v-model="form.accountId"
              :exclude="people.map(p => p.accountId)"
              :endpoint="`/api/programme-planning/entries/${entryId}/people`"
            />
          </UFormField>
          <UFormField
            name="role"
            :label="t('programme-planning.people.role.label')"
          >
            <USelect
              v-model="form.role"
              :items="roles"
            />
          </UFormField>
          <UCheckbox
            v-if="form.role === 'contact'"
            v-model="form.told"
            :label="t('programme-planning.people.told-label')"
          />
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="programme-planning-person"
          class="ms-auto"
          :label="t('programme-planning.people.add')"
        />
      </template>
    </UModal>
  </PageSection>
</template>
