<!-- Register (screen 14c, EL-20): those entitled and the papers cast, how many officials have let in or
     struck off, and the form to change one person, with a reason. Never a list of who has voted (R4). -->
<script setup lang="ts">
import { REGISTER_REASONS } from '../../shared/elections'
import type { ElectionConsole } from '../../shared/views'

type Change = keyof typeof REGISTER_REASONS
type Reason = (typeof REGISTER_REASONS)[Change][number]
const props = defineProps<{ detail: ElectionConsole }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const toast = useToast()
const { send, refusal } = useElectionsAct()
const registerForm = useFormRef('registerForm')
const base = computed(() => `/api/elections/${encodeURIComponent(props.detail.election.id)}`)
const { data, refresh } = await useAPI<{ added: number, struck: number }>(() => `${base.value}/register`, { key: `elections:register:${props.detail.election.id}` })
const state = reactive<{ accountId: string | undefined, change: Change, reason: Reason | undefined }>({ accountId: undefined, change: 'add', reason: undefined })
watch(() => state.change, () => {
  state.reason = undefined
})
const OPEN = ['scheduled', 'nominations', 'candidates', 'voting']
const open = computed(() => props.detail.mayRun && OPEN.includes(props.detail.election.state) && props.detail.election.votingClosesAt > Date.now())
const changes = computed(() => (['add', 'strike'] as const).map(value => ({ value, label: t(`elections.register.${value}`), description: t(`elections.register.${value}-help`) })))
const reasons = computed(() => REGISTER_REASONS[state.change].map(value => ({ value, label: t(`elections.register.reasons.${value}`) })))
const facts = computed(() => {
  const turnout = props.detail.turnout
  return [
    ...(turnout?.entitled !== null && turnout?.entitled !== undefined ? [{ label: t(turnout.at === 'close' ? 'elections.register.entitled-close' : 'elections.register.entitled-now'), value: turnout.entitled }] : []),
    ...(turnout ? [{ label: t('elections.register.voted'), value: turnout.voted, strong: true }] : []),
    { label: t('elections.register.added'), value: data.value?.added ?? 0 },
    { label: t('elections.register.struck'), value: data.value?.struck ?? 0 },
  ]
})

async function submit() {
  if (!await send(`${base.value}/register`, { ...state }, { form: registerForm.value })) return
  toast.add({ title: t(state.change === 'add' ? 'elections.register.added-toast' : 'elections.register.struck-toast'), color: 'success' })
  Object.assign(state, { accountId: undefined, reason: undefined })
  await refresh()
  emit('changed')
}
</script>

<template>
  <PageSection
    :title="t('elections.register.title')"
    :description="t('elections.register.help')"
  >
    <FactStrip
      :facts="facts"
      framed
    />
    <template
      v-if="open"
      #footer
    >
      <UForm
        ref="registerForm"
        :validate="() => needs({ accountId: state.accountId, reason: state.reason })"
        :state="state"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="change"
          :label="t('elections.register.change')"
          required
        >
          <URadioGroup
            v-model="state.change"
            :items="changes"
          />
        </UFormField>
        <UFormField
          name="accountId"
          :label="t('elections.register.person')"
          required
        >
          <PersonPicker
            v-model="state.accountId"
            :endpoint="`${base}/voters`"
            :placeholder="t('elections.register.search')"
          />
        </UFormField>
        <UFormField
          name="reason"
          :label="t('elections.register.reason')"
          required
        >
          <USelect
            v-model="state.reason"
            :items="reasons"
          />
        </UFormField>
        <UButton
          type="submit"
          loading-auto
          :label="t(state.change === 'add' ? 'elections.register.add-submit' : 'elections.register.strike-submit')"
        />
      </UForm>
    </template>
  </PageSection>
</template>
