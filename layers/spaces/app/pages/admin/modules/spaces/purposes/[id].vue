<!-- A purpose's page (spec part 5, "Purposes"; SP-07, SP-09): its fields, too many for a panel, and
     the rooms and resources that take it. `new` adds one. Bookings already made keep their priority. -->
<script setup lang="ts">
import type { Purpose, PurposeFields } from '../../../../../components/SpacesPurposeForm.vue'

interface Room { bookableId: string, name: string, kind: 'space' | 'resource', state: 'active' | 'paused', here: 'automatic' | 'approval' | null }
interface Read { purpose?: Purpose, rooms?: Room[], fallbacks: { maxLengthMinutes: number, maxAheadDays: number, minNoticeMinutes: number }, requirementChoices: { options: { value: string, label: string }[], labels: Record<string, string> } }

const LIST = '/admin/modules/spaces/purposes'
const { t } = useT()
const route = useRoute()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const id = computed(() => String(route.params.id))
const adding = computed(() => id.value === 'new')
// Adding reads the list's answer for the theatre's limits and the requirements to choose from.
const { data, status, error, refresh } = await useAPI<Read>(() => adding.value ? '/api/spaces/purposes' : `/api/spaces/purposes/${id.value}`, { key: `spaces:purpose:${id.value}` })
const purpose = computed(() => data.value?.purpose ?? null)
const title = computed(() => purpose.value?.name ?? t(adding.value ? 'spaces.purposes.add' : 'spaces.navigation.purposes.label'))
const trail = computed(() => [{ label: t('spaces.navigation.purposes.label'), to: LIST }])

const blank = (): PurposeFields => ({ name: '', description: '', tier: 5, openTo: 'bookers', needsProduction: false, approval: 'automatic', maxLengthMinutes: null, maxAheadDays: null, minNoticeMinutes: null, mayRepeat: true, canBeBumped: true, requirements: [] }) // not-policy: a new purpose's starting values
const fieldsOf = (p: Purpose): PurposeFields => ({ name: p.name, description: p.description ?? '', tier: p.tier, openTo: p.openTo, needsProduction: p.needsProduction, approval: p.approval, maxLengthMinutes: p.maxLengthMinutes, maxAheadDays: p.maxAheadDays, minNoticeMinutes: p.minNoticeMinutes, mayRepeat: p.mayRepeat, canBeBumped: p.canBeBumped, requirements: [...p.requirements] })
const form = ref<PurposeFields>(blank())
watch(purpose, (p) => { form.value = p ? fieldsOf(p) : blank() }, { immediate: true })
const purposeForm = useFormRef('purposeForm')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

async function save() {
  refusal.value = null
  const body = { ...form.value, name: form.value.name.trim(), description: form.value.description.trim() || null }
  try {
    if (purpose.value) await $api(`/api/spaces/purposes/${purpose.value.id}`, { method: 'PUT', body })
    else await $api('/api/spaces/purposes', { method: 'POST', body })
    toast.add({ title: t(purpose.value ? 'spaces.purposes.saved' : 'spaces.purposes.added', { name: body.name }), color: 'success' })
    await navigateTo(LIST)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

const roomLine = (r: Room) => [
  r.here ? t('spaces.purposes.rooms.here', { approval: t(`spaces.purposes.approval.${r.here}`) }) : t('spaces.purposes.rooms.follows'),
  r.state === 'paused' ? t('spaces.purposes.rooms.paused') : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="title"
    :trail="trail"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <UForm
            id="spaces-purpose"
            ref="purposeForm"
            class="space-y-4"
            :state="form"
            :validate="() => needs({ name: form.name })"
            novalidate
            @submit="save"
          >
            <SpacesPurposeForm
              v-model="form"
              :saved-tier="purpose?.tier ?? null"
              :fallbacks="d.fallbacks"
              :requirement-choices="d.requirementChoices"
            />
            <RefusalNotice :refusal="refusal" />
            <div class="flex gap-2">
              <UButton
                type="submit"
                :loading="purposeForm?.loading"
                :label="purpose ? t('spaces.save') : t('spaces.purposes.add')"
              />
              <UButton
                :to="LIST"
                color="neutral"
                variant="ghost"
                :label="t('spaces.book.cancel')"
              />
            </div>
          </UForm>
          <PageSection
            v-if="d.rooms"
            :title="t('spaces.purposes.rooms.title')"
            :description="t('spaces.purposes.rooms.help')"
          >
            <EmptyState
              v-if="!d.rooms.length"
              icon="i-lucide-door-closed"
              :title="t('spaces.purposes.rooms.none')"
              :description="t('spaces.purposes.rooms.none-help')"
            />
            <RecordList
              v-else
              :label="t('spaces.purposes.rooms.title')"
              flush
            >
              <RecordListItem
                v-for="r in d.rooms"
                :key="r.bookableId"
                :icon="r.kind === 'space' ? 'i-lucide-door-open' : 'i-lucide-package'"
                :name="r.name"
                :description="roomLine(r)"
                :to="`/admin/modules/spaces/bookables/${r.bookableId}?tab=purposes`"
              />
            </RecordList>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
