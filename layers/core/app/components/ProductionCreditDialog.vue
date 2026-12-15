<!-- Adding or changing one credit on a production (C-09), or on one performance (C-61): the person it
     links to, if any, the printed name, the role, the section and who sees it. Core's Credits tab and
     a module's own list of the same credits (Productions' People tab, UI-47) both open it. -->
<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import type { CreditSection, CreditVisibility, ProductionCredit } from '../composables/useProductionCredits'

interface Person { id: string, label: string }
const props = defineProps<{
  productionId: string
  /** Null adds a new credit. */
  credit: ProductionCredit | null
  sections: CreditSection[]
  /** The section a new credit starts in; the first open one when absent. */
  sectionTermId?: string
  performanceId?: string
  acts?: { id: string, name: string }[]
}>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const formId = useId()
const base = computed(() => `/api/core/productions/${props.productionId}/credits`)
const WHOLE = '' // the act select's value for a credit for the whole performance
const actItems = computed(() => [{ value: WHOLE, label: t('core.production-credits.whole') }, ...(props.acts ?? []).map(a => ({ value: a.id, label: a.name }))])
const VISIBILITY = computed(() => (['public', 'members', 'hidden'] as const).map(value => ({ value, label: t(`core.production-credits.visibility.${value}`) })))

const form = ref({ creditedName: '', role: '', sectionTermId: '', visibility: 'public' as CreditVisibility, person: undefined as Person | undefined, act: WHOLE })
const sectionItems = computed(() => props.sections.filter(s => !s.retired || s.id === form.value.sectionTermId).map(s => ({ value: s.id, label: s.label })))
const { formEl, refusal, submit } = useDialogSave(open, () => {
  const c = props.credit
  form.value = c
    ? { creditedName: c.creditedName, role: c.role, sectionTermId: c.sectionTermId, visibility: c.visibility, person: c.accountId ? { id: c.accountId, label: c.accountLabel ?? t('core.production-credits.unnamed') } : undefined, act: c.lineUpId ?? WHOLE }
    : { creditedName: '', role: '', sectionTermId: props.sectionTermId ?? props.sections.find(s => !s.retired)?.id ?? '', visibility: 'public', person: undefined, act: WHOLE }
  search.value = ''
})

// The person picker searches as the editor types. Someone who may not search people can still enter
// a printed name; the credit is simply not linked.
const search = ref('')
const people = ref<Person[]>([])
const searching = ref(false)
watchDebounced(search, async (q) => {
  if (q.trim().length < 2) {
    people.value = []
    return
  }
  searching.value = true
  try {
    people.value = (await $api<{ people: Person[] }>('/api/core/accounts', { query: { q } })).people
  }
  catch {
    people.value = []
  }
  finally {
    searching.value = false
  }
}, { debounce: 250 }) // not-policy: typing pause before a search
const personItems = computed(() => {
  const picked = form.value.person
  return picked && !people.value.some(p => p.id === picked.id) ? [picked, ...people.value] : people.value
})
watch(() => form.value.person, (p) => {
  if (p && !form.value.creditedName.trim()) form.value.creditedName = p.label
})

const save = () => submit(async () => {
  const body = {
    creditedName: form.value.creditedName,
    role: form.value.role,
    sectionTermId: form.value.sectionTermId,
    visibility: form.value.visibility,
    accountId: form.value.person?.id ?? null,
  }
  const scope = form.value.act ? { lineUpId: form.value.act } : { performanceId: props.performanceId ?? null }
  if (props.credit) await $api<{ id: string }>(`${base.value}/${props.credit.id}` as string, { method: 'PATCH', body })
  else await $api<{ id: string }>(base.value as string, { method: 'POST', body: { ...body, ...scope } })
  toast.add({ title: props.credit ? t('core.production-credits.saved') : t('core.production-credits.added'), color: 'success' })
  emit('saved')
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="credit ? t('core.production-credits.edit-title') : t('core.production-credits.add')"
    :description="t('core.production-credits.form-description')"
  >
    <template #body>
      <UForm
        :id="formId"
        ref="formEl"
        :state="form"
        :validate="() => needs({ creditedName: form.creditedName, role: form.role, sectionTermId: form.sectionTermId })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="performanceId && acts?.length"
          :label="t('core.production-credits.for')"
          :help="credit ? t('core.production-credits.for.help') : undefined"
        >
          <USelect
            v-model="form.act"
            :items="actItems"
            :disabled="!!credit"
          />
        </UFormField>
        <UFormField
          :label="t('core.production-credits.person')"
          :help="t('core.production-credits.person.help')"
        >
          <UInputMenu
            v-model="form.person"
            v-model:search-term="search"
            :items="personItems"
            :loading="searching"
            ignore-filter
            :placeholder="t('core.production-credits.person.placeholder')"
            class="w-full"
          />
        </UFormField>
        <UFormField
          name="creditedName"
          :label="t('core.production-credits.printed-name')"
          required
        >
          <UInput
            v-model="form.creditedName"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="role"
          :label="t('core.production-credits.role')"
          :help="t('core.production-credits.role.help')"
          required
        >
          <UInput
            v-model="form.role"
            maxlength="120"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            name="sectionTermId"
            :label="t('core.production-credits.section')"
          >
            <USelect
              v-model="form.sectionTermId"
              :items="sectionItems"
            />
          </UFormField>
          <UFormField :label="t('core.production-credits.who-sees')">
            <USelect
              v-model="form.visibility"
              :items="VISIBILITY"
            />
          </UFormField>
        </div>
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          :label="t('core.production-credits.cancel')"
          color="neutral"
          variant="ghost"
          @click="open = false"
        />
        <UButton
          type="submit"
          :form="formId"
          :loading="formEl?.loading"
          :label="credit ? t('core.production-credits.save') : t('core.production-credits.add')"
        />
      </div>
    </template>
  </UModal>
</template>
