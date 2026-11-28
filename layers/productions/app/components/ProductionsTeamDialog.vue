<!-- Adding someone to the team, or changing their position (S1, PD-02, PD-09): the person, the position,
     the character when it is credited by character, and whether the credit is public or follows. -->
<script setup lang="ts">
import type { PositionRow, TeamRow } from '../../shared/productions'

const props = defineProps<{ productionId: string, member: TeamRow | null, positions: PositionRow[], offerCredits: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [message: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = reactive({ accountId: undefined as string | undefined, positionId: undefined as string | undefined, characterName: '', joinedOn: undefined as string | undefined, credit: true, updateCredit: true })
const picked = ref<string>('')
const base = computed(() => `/api/productions/${encodeURIComponent(props.productionId)}/team`)
const position = computed(() => props.positions.find(p => p.id === form.positionId))
const positionItems = computed(() => props.positions.map(p => ({ value: p.id, label: p.name, description: p.departmentLabel })))
let idempotency = ''

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  idempotency = crypto.randomUUID()
  const m = props.member
  Object.assign(form, { accountId: m?.accountId, positionId: m?.positionId, characterName: m?.characterName ?? '', joinedOn: undefined, credit: props.offerCredits, updateCredit: true })
  picked.value = m?.name ?? ''
})

const required = () => needs({ ...(props.member ? {} : { accountId: form.accountId }), positionId: form.positionId, ...(position.value?.perCharacter ? { characterName: form.characterName.trim() } : {}) })

async function save() {
  refusal.value = null
  const characterName = position.value?.perCharacter ? form.characterName.trim() : undefined
  try {
    if (props.member) {
      await $api(`${base.value}/${props.member.teamMemberId}` as string, { method: 'PATCH', body: { positionId: form.positionId, characterName: characterName ?? null, updateCredit: form.updateCredit } })
      emit('saved', t('productions.team.changed', { name: props.member.name }))
    }
    else {
      await $api(base.value as string, { method: 'POST', headers: { 'idempotency-key': idempotency }, body: { accountId: form.accountId, positionId: form.positionId, characterName, joinedOn: form.joinedOn, credit: form.credit } })
      emit('saved', t('productions.team.added', { name: picked.value, position: position.value?.name ?? '' }))
    }
    open.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="member ? t('productions.team.change', { name: member.name }) : t('productions.team.add')"
  >
    <template #body>
      <UForm
        id="productions-team-member"
        ref="formEl"
        :state="form"
        :validate="required"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="!member"
          name="accountId"
          :label="t('productions.team.person')"
          required
        >
          <PersonPicker
            v-model="form.accountId"
            :endpoint="`${base}/people`"
            @picked="p => picked = p?.label ?? ''"
          />
        </UFormField>
        <UFormField
          name="positionId"
          :label="t('productions.team.position')"
          required
        >
          <USelectMenu
            v-model="form.positionId"
            :items="positionItems"
            value-key="value"
          />
        </UFormField>
        <UFormField
          v-if="position?.perCharacter"
          name="characterName"
          :label="t('productions.team.character')"
          required
        >
          <UInput
            v-model="form.characterName"
            maxlength="120"
          />
        </UFormField>
        <template v-if="!member">
          <UFormField
            name="joinedOn"
            :label="t('productions.team.joined')"
            :help="t('productions.team.joined-help')"
          >
            <FieldDate v-model="form.joinedOn" />
          </UFormField>
          <UFormField
            name="credit"
            :help="t('productions.team.credit-help')"
          >
            <UCheckbox
              v-model="form.credit"
              :label="t('productions.team.credit-as', { role: position?.creditRole ?? position?.name ?? t('productions.team.position-word') })"
            />
          </UFormField>
        </template>
        <UFormField
          v-else
          name="updateCredit"
        >
          <UCheckbox
            v-model="form.updateCredit"
            :label="t('productions.team.update-credit')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-team-member"
        :label="member ? t('productions.team.save') : t('productions.team.add')"
        :loading="formEl?.loading"
      />
    </template>
  </USlideover>
</template>
