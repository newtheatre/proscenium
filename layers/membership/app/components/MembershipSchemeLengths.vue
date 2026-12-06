<!-- A scheme's lengths (MEM-01, MEM-56), with the date a membership taken today would run to. Added
     from a window, withdrawn or offered again from the row's menu with an Undo. -->
<script setup lang="ts">
import { z } from 'zod'
import type { MembershipSchemeDetail } from '../utils/membership-scheme'

type Option = MembershipSchemeDetail['options'][number]

const props = defineProps<{ detail: MembershipSchemeDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { day } = useDates()
const toast = useToast()
const { offer } = useUndo()

const schemeId = computed(() => props.detail.scheme.id)
const fixed = computed(() => props.detail.scheme.lengthRule === 'fixed')
const unit = computed(() => t(`membership.screens.units.${fixed.value ? 'years' : 'months'}`))

const option = reactive({ name: '', count: 12, idempotency: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const adding = ref(false)
const schema = z.object({ name: z.string().trim().min(1).max(40), count: z.number().int().min(1).max(120) }) // not-policy: the route's bounds
function openAdd() {
  Object.assign(option, { name: '', count: fixed.value ? 1 : 12, idempotency: crypto.randomUUID() })
  refusal.value = null
  adding.value = true
}
async function add() {
  refusal.value = null
  try {
    await $api(`/api/membership/schemes/${schemeId.value}/options` as string, { method: 'POST', headers: { 'idempotency-key': option.idempotency }, body: { name: option.name, count: option.count } })
    toast.add({ title: t('membership.screens.lengths.added', { name: option.name.trim() }), color: 'success' })
    adding.value = false
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

const setOption = (o: Option, state: Option['state']) => $api(`/api/membership/schemes/${schemeId.value}/options/${o.id}` as string, { method: 'PATCH', body: { state } })
async function toggle(o: Option) {
  const to = o.state === 'offered' ? 'withdrawn' : 'offered'
  await setOption(o, to)
  emit('changed')
  offer(t(`membership.screens.lengths.${to}-done`, { name: o.name }), async () => {
    await setOption(o, o.state)
    emit('changed')
  })
}
const actionsFor = (o: Option) => [[o.state === 'offered'
  ? { label: t('membership.screens.lengths.withdraw'), icon: 'i-lucide-archive', onSelect: () => toggle(o) }
  : { label: t('membership.screens.lengths.offer'), icon: 'i-lucide-archive-restore', onSelect: () => toggle(o) }]]
const offered = computed(() => props.detail.options.filter(o => o.state === 'offered'))
const withdrawn = computed(() => props.detail.options.filter(o => o.state === 'withdrawn'))
const showWithdrawn = ref(false)
const ends = (o: Option) => {
  if (props.detail.endsByList) return t('membership.screens.lengths.ends-by-list')
  const endsOn = props.detail.example.find(e => e.lengthOptionId === o.id)?.endsOn
  return endsOn ? t('membership.screens.lengths.example', { date: day(endsOn) }) : undefined
}
const membershipLengthForm = useFormRef('membershipLengthForm')
</script>

<template>
  <PageSection
    v-if="detail.scheme.lengthRule === 'indefinite'"
    :title="t('membership.screens.lengths.title')"
    :description="t('membership.screens.lengths.indefinite')"
  />
  <PageSection
    v-else
    :title="t('membership.screens.lengths.title')"
    :description="t('membership.screens.lengths.help', { unit: unit.toLocaleLowerCase() })"
  >
    <template
      v-if="detail.options.length"
      #actions
    >
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        :label="t('membership.screens.lengths.add')"
        @click="openAdd"
      />
    </template>
    <EmptyState
      v-if="!detail.options.length"
      :title="t('membership.screens.lengths.empty')"
      :description="t('membership.screens.lengths.empty-help')"
      icon="i-lucide-calendar-range"
      :action="{ icon: 'i-lucide-plus', label: t('membership.screens.lengths.add'), onClick: openAdd }"
    />
    <template v-else>
      <RecordList
        v-if="offered.length"
        :label="t('membership.screens.lengths.title')"
      >
        <RecordListItem
          v-for="o in offered"
          :key="o.id"
          :name="o.name"
          :description="ends(o)"
        >
          <RowActions
            :items="actionsFor(o)"
            :label="t('membership.screens.lengths.actions', { name: o.name })"
          />
        </RecordListItem>
      </RecordList>
      <CollapsibleDivider
        v-model:open="showWithdrawn"
        :label="t('membership.screens.lengths.withdrawn-heading')"
        :count="withdrawn.length"
      >
        <RecordList :label="t('membership.screens.lengths.withdrawn-heading')">
          <RecordListItem
            v-for="o in withdrawn"
            :key="o.id"
            :name="o.name"
            :description="t('membership.screens.lengths.withdrawn')"
            muted
          >
            <RowActions
              :items="actionsFor(o)"
              :label="t('membership.screens.lengths.actions', { name: o.name })"
            />
          </RecordListItem>
        </RecordList>
      </CollapsibleDivider>
    </template>

    <UModal
      v-model:open="adding"
      :title="t('membership.screens.lengths.add')"
    >
      <template #body>
        <UForm
          id="membership-length-form"
          ref="membershipLengthForm"
          :state="option"
          :schema="schema"
          class="grid gap-4 sm:grid-cols-2"
          novalidate
          @submit="add"
        >
          <RefusalNotice
            :refusal="refusal"
            class="sm:col-span-2"
          />
          <UFormField
            name="name"
            :label="t('membership.screens.lengths.name')"
            required
          >
            <UInput
              v-model="option.name"
              maxlength="40"
              :placeholder="t('membership.screens.lengths.name-placeholder')"
            />
          </UFormField>
          <UFormField
            name="count"
            :label="unit"
            required
          >
            <FieldNumber
              v-model="option.count"
              :min="1"
              :max="120"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="membership-length-form"
          :loading="membershipLengthForm?.loading"
          :label="t('membership.screens.lengths.add')"
        />
      </template>
    </UModal>
  </PageSection>
</template>
