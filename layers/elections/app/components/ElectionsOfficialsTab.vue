<!-- Officials (EL-03): the returning officer, deputies, scrutineers and tellers of this election.
     Appointment is by account search; standing down ends the person's authority over it. -->
<script setup lang="ts">
import { OFFICIAL_ROLES } from '../../shared/elections'
import type { OfficialRole } from '../../shared/elections'
import type { ElectionConsole, OfficialView } from '../../shared/views'

const props = defineProps<{ detail: ElectionConsole }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const toast = useToast()
const { confirm } = useConfirm()
const { send, refusal } = useElectionsAct()
const appointForm = useFormRef('appointForm')
const state = reactive<{ accountId: string | undefined, role: OfficialRole }>({ accountId: undefined, role: 'returning-officer' })
const roles = computed(() => OFFICIAL_ROLES.map(r => ({ value: r, label: t(`elections.roles.${r}`) })))
const open = computed(() => props.detail.mayManage && !['final', 'cancelled'].includes(props.detail.election.state))
const path = computed(() => `/api/elections/${encodeURIComponent(props.detail.election.id)}/officials`)

async function appoint() {
  if (!await send(path.value, { accountId: state.accountId, role: state.role }, { form: appointForm.value })) return
  toast.add({ title: t('elections.officials.appointed'), color: 'success' })
  state.accountId = undefined
  emit('changed')
}
async function standDown(o: OfficialView) {
  if (!await confirm({ verb: t('elections.officials.stand-down'), thing: o.name, consequence: t('elections.officials.stand-down-consequence', { role: t(`elections.roles.${o.role}`) }) })) return
  if (!await send(`${path.value}/${encodeURIComponent(o.id)}/end`)) return
  toast.add({ title: t('elections.officials.stood-down', { name: o.name }), color: 'success' })
  emit('changed')
}
</script>

<template>
  <PageSection
    :title="t('elections.overview.tabs.officials')"
    :description="t('elections.officials.help')"
  >
    <RefusalNotice :refusal="refusal" />
    <RecordList
      v-if="detail.officials.length"
      :label="t('elections.overview.tabs.officials')"
      flush
    >
      <RecordListItem
        v-for="o in detail.officials"
        :key="o.id"
        icon="i-lucide-user-round"
        :name="o.name"
        :description="o.endedAt === null ? t(`elections.roles.${o.role}`) : t('elections.officials.ended', { role: t(`elections.roles.${o.role}`) })"
        :muted="o.endedAt !== null"
      >
        <template #trailing>
          <RowActions
            :label="t('elections.officials.actions-for', { name: o.name })"
            :items="open && o.endedAt === null ? [{ label: t('elections.officials.stand-down'), icon: 'i-lucide-user-minus', color: 'error' as const, onSelect: () => standDown(o) }] : []"
          />
        </template>
      </RecordListItem>
    </RecordList>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('elections.officials.none') }}
    </p>
    <template
      v-if="open"
      #footer
    >
      <UForm
        ref="appointForm"
        :state="state"
        :validate="() => needs({ accountId: state.accountId })"
        class="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
        novalidate
        @submit="appoint"
      >
        <UFormField
          name="accountId"
          :label="t('elections.officials.person')"
          required
        >
          <PersonPicker
            v-model="state.accountId"
            :placeholder="t('elections.officials.search')"
          />
        </UFormField>
        <UFormField
          name="role"
          :label="t('elections.officials.role')"
        >
          <USelect
            v-model="state.role"
            :items="roles"
          />
        </UFormField>
        <UButton
          type="submit"
          icon="i-lucide-user-plus"
          loading-auto
          :label="t('elections.officials.appoint')"
        />
      </UForm>
    </template>
  </PageSection>
</template>
