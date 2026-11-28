<!-- Adding someone to the team, or changing their position (S1, PD-02, PD-09): the person, the position,
     the character when it is credited by character, and whether the credit is public or follows. A position's
     training it needs warns under the position field and never stops the save (PD-42). -->
<script setup lang="ts">
import type { CreditedRow, PositionRow, TeamRow } from '../../shared/productions'

const props = defineProps<{ productionId: string, member: TeamRow | null, positions: PositionRow[], offerCredits: boolean, credited?: CreditedRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [message: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const form = reactive({ accountId: undefined as string | undefined, positionId: undefined as string | undefined, characterName: '', joinedOn: undefined as string | undefined, credit: true, updateCredit: true })
const picked = ref<string>('')
const base = computed(() => `/api/productions/${encodeURIComponent(props.productionId)}/team`)
const position = computed(() => props.positions.find(p => p.id === form.positionId))
const gaps = useTrainingWarning(() => props.productionId, toRef(form, 'accountId'), position)
const positionItems = computed(() => props.positions.map(p => ({ value: p.id, label: p.name, description: p.departmentLabel })))
const { formEl, refusal, submit } = useDialogForm(open, () => {
  const m = props.member
  const c = m ? null : props.credited
  Object.assign(form, { accountId: m?.accountId ?? c?.accountId, positionId: m?.positionId ?? c?.positionId ?? undefined, characterName: m?.characterName ?? '', joinedOn: undefined, credit: props.offerCredits, updateCredit: true })
  picked.value = m?.name ?? c?.name ?? ''
})

const required = () => needs({ ...(props.member ? {} : { accountId: form.accountId }), positionId: form.positionId, ...(position.value?.perCharacter ? { characterName: form.characterName.trim() } : {}) })

const save = () => submit(async (key) => {
  const characterName = position.value?.perCharacter ? form.characterName.trim() : undefined
  if (props.member) {
    await $api(`${base.value}/${props.member.teamMemberId}` as string, { method: 'PATCH', body: { positionId: form.positionId, characterName: characterName ?? null, updateCredit: form.updateCredit } })
    emit('saved', t('productions.team.changed', { name: props.member.name }))
  }
  else {
    await $api(base.value as string, { method: 'POST', headers: { 'idempotency-key': key }, body: { accountId: form.accountId, positionId: form.positionId, characterName, joinedOn: form.joinedOn, ...(props.credited ? { creditId: props.credited.creditId } : { credit: form.credit }) } })
    emit('saved', t('productions.team.added', { name: picked.value, position: position.value?.name ?? '' }))
  }
})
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
        <p
          v-if="!member && credited"
          class="text-sm"
        >
          {{ t('productions.team.adding-credited', { name: credited.name, role: credited.role }) }}
        </p>
        <UFormField
          v-if="!member && !credited"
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
        <UAlert
          v-if="gaps.length"
          color="warning"
          variant="subtle"
          icon="i-lucide-graduation-cap"
          :title="t('productions.team.training-warning', { position: position?.name ?? '' })"
        >
          <template #description>
            <ul class="space-y-1">
              <li
                v-for="g in gaps"
                :key="g.ref"
              >
                {{ g.reason ?? g.label }}
                <ULink
                  v-if="g.remedy"
                  :to="g.remedy.to"
                  class="underline"
                >
                  {{ g.remedy.label }}
                </ULink>
              </li>
            </ul>
          </template>
        </UAlert>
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
            v-if="!credited"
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
