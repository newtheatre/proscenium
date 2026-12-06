<!-- One verification list (MEM-20, MEM-57; V18, V19). A strip of facts says what it holds; Load file
     and Add entry sit at the top and open a window each, with Remove an entry and Delete in the
     menu; the page itself checks one entry, finds entries by name and keeps the list's details.
     Nothing here shows the list itself. -->
<script setup lang="ts">
interface Shape { kind: 'digits' | 'letters-and-digits', min: number, max: number }
interface List { id: string, name: string, keyKind: 'email' | 'reference', entryCount: number, validUntil: string | null, referenceLabel: string | null, referenceNoun: string | null, referenceShape: Shape | null, uploadedAt: number, loaded: boolean }
interface Detail { list: List, schemes: { id: string, name: string }[], keySet: boolean, byHand: number }

const route = useRoute()
const id = computed(() => String(route.params.id))
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { day } = useDates()
const toast = useToast()
const { confirm } = useConfirm()
const { data, status, error, refresh } = await useAPI<Detail>(() => `/api/membership/lists/${id.value}`, { key: `membership:list:${id.value}` })
const list = computed(() => data.value?.list)
const base = computed(() => `/api/membership/lists/${id.value}`)
const valueLabel = computed(() => t(`membership.screens.list.value-${list.value?.keyKind ?? 'reference'}`))
const loading = ref(false)
const adding = ref(false)
const removing = ref(false)

const details = reactive({ name: '', validUntil: '', referenceLabel: '', referenceNoun: '', shapeKind: 'digits' as Shape['kind'], min: 8, max: 8 })
watch(list, (l) => {
  if (l) Object.assign(details, { name: l.name, validUntil: l.validUntil ?? '', referenceLabel: l.referenceLabel ?? '', referenceNoun: l.referenceNoun ?? '', shapeKind: l.referenceShape?.kind ?? 'digits', min: l.referenceShape?.min ?? 8, max: l.referenceShape?.max ?? 8 })
}, { immediate: true })
const detailsRefusal = ref<ReturnType<typeof toRefusal> | null>(null)
const membershipListDetailsForm = useFormRef('membershipListDetailsForm')
async function saveDetails() {
  detailsRefusal.value = null
  const reference = list.value?.keyKind === 'reference'
  try {
    await $api(base.value as string, {
      method: 'PATCH',
      body: { name: details.name, validUntil: details.validUntil || null, ...(reference ? { referenceLabel: details.referenceLabel, referenceNoun: details.referenceNoun.trim() || null, referenceShape: { kind: details.shapeKind, min: details.min, max: Math.max(details.min, details.max) } } : {}) },
    })
    toast.add({ title: t('membership.screens.list.saved'), color: 'success' })
    await refresh()
  }
  catch (e) {
    detailsRefusal.value = toRefusal(e)
    membershipListDetailsForm.value?.setErrors(fieldErrors(detailsRefusal.value))
  }
}
async function remove() {
  if (!(await confirm({ verb: t('membership.screens.list.verb-delete'), thing: list.value!.name, consequence: t('membership.screens.list.confirm-delete'), button: t('membership.screens.list.delete') }))) return
  try {
    await $api(base.value as string, { method: 'DELETE', body: {} })
    await navigateTo('/admin/modules/membership/lists')
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
const actions = computed(() => [
  [
    { label: t('membership.screens.list.add-entry'), icon: 'i-lucide-plus', onSelect: () => { adding.value = true } },
    { label: t('membership.screens.list.remove-entry'), icon: 'i-lucide-user-minus', onSelect: () => { removing.value = true } },
  ],
  [{ label: t('membership.screens.list.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: remove }],
])
// What the list holds, at a glance.
const facts = computed(() => {
  const l = list.value
  if (!l) return []
  return [
    { label: t('membership.screens.list.fact-holds'), value: t(`membership.screens.lists.kinds.${l.keyKind}`) },
    { label: t('membership.screens.list.fact-entries'), value: String(l.entryCount) },
    // Added by staff and kept through file loads until a file holds them too.
    ...(data.value?.byHand ? [{ label: t('membership.screens.list.fact-by-hand'), value: String(data.value.byHand) }] : []),
    ...(l.validUntil ? [{ label: t('membership.screens.list.valid-until'), value: day(l.validUntil) }] : []),
    { label: t('membership.screens.list.fact-loaded'), value: l.loaded ? day(l.uploadedAt) : t('membership.screens.list.fact-never') },
    // One scheme is a link to it; several are named.
    { label: t('membership.screens.list.fact-used-by'), value: data.value?.schemes.length ? data.value.schemes.map(s => s.name).join(', ') : t('membership.screens.list.fact-no-scheme'), to: data.value?.schemes.length === 1 ? `/admin/modules/membership/schemes/${data.value.schemes[0]!.id}` : undefined },
  ]
})
</script>

<template>
  <PageFrame
    :title="list?.name ?? t('membership.navigation.lists.label')"
    :trail="[{ label: t('membership.navigation.lists.label'), to: '/admin/modules/membership/lists' }]"
    width="reading"
  >
    <template
      v-if="list"
      #primary
    >
      <!-- Loading the file is what the page is for; adding one entry by hand sits in the menu with removing one. -->
      <UButton
        icon="i-lucide-upload"
        :label="t('membership.screens.list.load')"
        :disabled="!data?.keySet"
        @click="loading = true"
      />
      <RowActions
        :items="actions"
        :label="t('membership.screens.list.actions', { list: list.name })"
        variant="outline"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data && list"
        class="space-y-6"
      >
        <UAlert
          v-if="!data.keySet"
          color="warning"
          variant="subtle"
          icon="i-lucide-key-round"
          :title="t('membership.screens.lists.no-key')"
        >
          <template #description>
            {{ t('membership.screens.list.no-key-here') }}
            <ULink
              to="/admin/modules/membership/lists"
              class="font-medium underline"
            >
              {{ t('membership.screens.list.no-key-link') }}
            </ULink>
          </template>
        </UAlert>
        <FactStrip :facts="facts" />

        <MembershipListCheck
          :base="base"
          :key-kind="list.keyKind"
          :value-label="valueLabel"
        />

        <MembershipListNameSearch
          :base="base"
          @removed="refresh()"
        />

        <PageSection :title="t('membership.screens.list.details')">
          <UForm
            id="membership-list-details"
            ref="membershipListDetailsForm"
            :state="details"
            :validate="() => listErrors({ name: details.name, referenceLabel: list?.keyKind === 'reference' ? details.referenceLabel : undefined })"
            class="space-y-4"
            novalidate
            @submit="saveDetails"
          >
            <RefusalNotice :refusal="detailsRefusal" />
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField
                name="name"
                :label="t('membership.screens.list.name')"
                required
              >
                <UInput
                  v-model="details.name"
                  maxlength="80"
                />
              </UFormField>
              <UFormField
                name="validUntil"
                :label="t('membership.screens.list.valid-until')"
                :help="t('membership.screens.list.valid-until-help')"
              >
                <FieldDate v-model="details.validUntil" />
              </UFormField>
            </div>
            <MembershipListShape
              v-if="list.keyKind === 'reference'"
              v-model:label="details.referenceLabel"
              v-model:noun="details.referenceNoun"
              v-model:kind="details.shapeKind"
              v-model:min="details.min"
              v-model:max="details.max"
              :label-error="detailsRefusal?.fields?.referenceLabel ? detailsRefusal.reason : undefined"
              :noun-error="detailsRefusal?.fields?.referenceNoun ? detailsRefusal.reason : undefined"
            />
          </UForm>
          <template #footer>
            <UButton
              type="submit"
              form="membership-list-details"
              :loading="membershipListDetailsForm?.loading"
              :label="t('membership.screens.list.save')"
            />
          </template>
        </PageSection>
      </div>
    </DataBoundary>

    <template v-if="list">
      <MembershipListLoadModal
        v-model:open="loading"
        :base="base"
        :key-kind="list.keyKind"
        @loaded="refresh()"
      />
      <MembershipListEntryModal
        v-model:open="adding"
        :base="base"
        :value-label="valueLabel"
        @added="refresh()"
      />
      <MembershipListRemoveModal
        v-model:open="removing"
        :base="base"
        :value-label="valueLabel"
        @removed="refresh()"
      />
    </template>
  </PageFrame>
</template>
