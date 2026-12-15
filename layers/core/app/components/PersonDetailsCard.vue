<!-- Who a person is, beside their console page (ID-46): name, pronouns and their addresses, edited in
     place. An added address does nothing until its link is used; the server keeps ID-12's rules. -->
<script setup lang="ts">
import { z } from 'zod'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { RefusalView } from '../utils/refusal'

interface Address { id: string, address: string, verified: boolean, audience: boolean }
const props = defineProps<{ person: { id: string, name: string | null, pronouns: string | null, addresses: Address[] }, title: string, mayUpdate: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()
const { offer } = useUndo()
const refusal = ref<RefusalView | null>(null)
const base = computed(() => `/api/core/accounts/${encodeURIComponent(props.person.id)}`)

// Details: the same limits as the person's own form. Undo puts back what was there.
const detailsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  pronouns: z.string().trim().max(40),
})
const editing = ref(false)
const details = reactive({ name: '', pronouns: '' })
const detailsForm = useFormRef('detailsForm')
const detailsRefusal = ref<RefusalView | null>(null)
function openDetails() {
  Object.assign(details, { name: props.person.name ?? '', pronouns: props.person.pronouns ?? '' })
  detailsRefusal.value = null
  editing.value = true
}
const patch = (body: Record<string, string | null>) => $api<unknown>(base.value, { method: 'PATCH', body })
async function saveDetails() {
  const p = props.person
  const before = { pronouns: p.pronouns, ...(p.name ? { name: p.name } : {}) }
  detailsRefusal.value = null
  try {
    await patch({ name: details.name.trim(), pronouns: details.pronouns.trim() || null })
    editing.value = false
    // A nameless account cannot be made nameless again, so Undo there keeps the name.
    offer(t('core.person.details.saved'), async () => {
      await patch(before)
      emit('changed')
    })
    emit('changed')
  }
  catch (e) {
    detailsRefusal.value = toRefusal(e)
  }
}

const addresses = (): string => `${base.value}/addresses`
const addressAt = (a: Address): string => `${addresses()}/${encodeURIComponent(a.id)}`
const addingAddress = ref(false)
const newAddress = reactive({ address: '' })
const addressSchema = z.object({ address: z.email().max(254) })
const addressForm = useFormRef('addressForm')
const addRefusal = ref<RefusalView | null>(null)
const heldBy = computed(() => addRefusal.value?.code === 'core.address.on-another-account' ? addRefusal.value.detail?.accountId : undefined)
function openAddAddress() {
  newAddress.address = ''
  addRefusal.value = null
  addingAddress.value = true
}
async function sendLink(address: string) {
  await $api<unknown>(addresses(), { method: 'POST', body: { address } })
  toast.add({ title: t('core.person.email.sent', { address }), color: 'success' })
  emit('changed')
}
async function addAddress() {
  addRefusal.value = null
  try {
    await sendLink(newAddress.address.trim())
    addingAddress.value = false
  }
  catch (e) {
    addRefusal.value = toRefusal(e)
  }
}
async function writeTo(a: Address) {
  const was = props.person.addresses.find(x => x.audience)
  refusal.value = null
  try {
    await $api<unknown>(addressAt(a), { method: 'PUT', body: { use: 'audience' } })
    offer(t('core.person.email.now-used', { address: a.address }), was
      ? async () => {
        await $api<unknown>(addressAt(was), { method: 'PUT', body: { use: 'audience' } })
        emit('changed')
      }
      : undefined)
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
async function removeAddress(a: Address) {
  if (!await confirm({ verb: t('core.person.email.remove'), thing: a.address, consequence: t('core.person.email.remove-consequence'), button: t('core.person.email.remove') })) return
  refusal.value = null
  try {
    await $api<unknown>(addressAt(a), { method: 'DELETE', body: {} })
    toast.add({ title: t('core.person.email.removed', { address: a.address }), color: 'success' })
    emit('changed')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
function addressActions(a: Address): DropdownMenuItem[][] {
  const groups: DropdownMenuItem[][] = []
  const main: DropdownMenuItem[] = []
  if (a.verified && !a.audience) main.push({ label: t('core.person.email.use-audience'), icon: 'i-lucide-mail-check', onSelect: () => { void writeTo(a) } })
  if (!a.verified) {
    main.push({ label: t('core.person.email.resend'), icon: 'i-lucide-send', onSelect: () => {
      refusal.value = null
      sendLink(a.address).catch((e) => { refusal.value = toRefusal(e) })
    } })
  }
  if (main.length) groups.push(main)
  if (!a.audience) groups.push([{ label: t('core.person.email.remove'), icon: 'i-lucide-trash-2', color: 'error', onSelect: () => { void removeAddress(a) } }])
  return groups
}
</script>

<template>
  <PageSection :title="t('core.person.details.title')">
    <template
      v-if="mayUpdate"
      #actions
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-pencil"
        :label="t('core.person.details.edit')"
        @click="openDetails"
      />
    </template>
    <RefusalNotice :refusal="refusal" />
    <dl class="space-y-2 text-sm">
      <div>
        <dt class="text-muted">
          {{ t('core.person.details.name') }}
        </dt>
        <dd>{{ person.name ?? t('core.person.details.none') }}</dd>
      </div>
      <div>
        <dt class="text-muted">
          {{ t('core.person.details.pronouns') }}
        </dt>
        <dd>{{ person.pronouns ?? t('core.person.details.none') }}</dd>
      </div>
    </dl>
    <FieldGroup :title="t('core.person.addresses')">
      <template
        v-if="mayUpdate"
        #actions
      >
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-plus"
          :label="t('core.person.email.add')"
          :aria-label="t('core.person.email.add-long')"
          @click="openAddAddress"
        />
      </template>
      <p
        v-if="!person.addresses.length"
        class="text-sm text-muted"
      >
        {{ t('core.person.no-addresses') }}
      </p>
      <RecordList
        v-else
        :label="t('core.person.addresses')"
      >
        <RecordListItem
          v-for="a in person.addresses"
          :key="a.id"
        >
          <template #name>
            <span class="break-all">{{ a.address }}</span>
          </template>
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge
              :tone="a.verified ? 'success' : 'neutral'"
              :label="a.verified ? t('core.person.verified') : t('core.person.unverified')"
            />
            <StatusBadge
              v-if="a.audience"
              tone="info"
              :label="t('core.person.email.audience')"
            />
          </div>
          <template
            v-if="mayUpdate"
            #trailing
          >
            <RowActions
              :items="addressActions(a)"
              :label="t('core.person.email.actions', { address: a.address })"
            />
          </template>
        </RecordListItem>
      </RecordList>
    </FieldGroup>

    <UModal
      v-model:open="editing"
      :title="t('core.person.details.edit-title', { name: title })"
    >
      <template #body>
        <UForm
          id="person-details"
          ref="detailsForm"
          :schema="detailsSchema"
          :state="details"
          class="space-y-4"
          novalidate
          @submit="saveDetails"
        >
          <RefusalNotice :refusal="detailsRefusal" />
          <UFormField
            name="name"
            :label="t('core.person.details.name')"
            required
          >
            <UInput
              v-model="details.name"
              autocomplete="off"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="pronouns"
            :label="t('core.person.details.pronouns')"
          >
            <UInput
              v-model="details.pronouns"
              autocomplete="off"
              maxlength="40"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="person-details"
          :loading="detailsForm?.loading"
          :label="t('core.person.details.save')"
        />
      </template>
    </UModal>

    <UModal
      v-model:open="addingAddress"
      :title="t('core.person.email.add-title', { name: title })"
      :description="t('core.person.email.add-help')"
    >
      <template #body>
        <UForm
          id="person-address"
          ref="addressForm"
          :schema="addressSchema"
          :state="newAddress"
          class="space-y-4"
          novalidate
          @submit="addAddress"
        >
          <RefusalNotice :refusal="addRefusal" />
          <UButton
            v-if="heldBy"
            color="neutral"
            variant="outline"
            icon="i-lucide-merge"
            :label="t('core.person.email.merge')"
            :to="`/console/people/merge?survivorId=${encodeURIComponent(person.id)}&mergedAccountId=${encodeURIComponent(heldBy)}`"
          />
          <UFormField
            name="address"
            :label="t('core.person.email.address')"
            required
          >
            <UInput
              v-model="newAddress.address"
              type="email"
              autocomplete="off"
              maxlength="254"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="person-address"
          :loading="addressForm?.loading"
          :label="t('core.person.email.send-link')"
        />
      </template>
    </UModal>
  </PageSection>
</template>
