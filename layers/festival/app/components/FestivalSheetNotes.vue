<!-- A venue-day sheet's hand-over notes (VD-5): newest first, never edited, with a box to add one
     for holders of festival.sheet.note. Incidents belong in an incident report, the box says. -->
<script setup lang="ts">
import { z } from 'zod'
import type { SheetNote } from '../../shared/sheet'
import { LIMITS } from '../../shared/festival'

const props = defineProps<{ notes: SheetNote[], canNote: boolean, post: string }>()
const emit = defineEmits<{ added: [] }>()
const { t } = useT()
const { dateTime } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const schema = z.object({ body: z.string().trim().min(1, t('festival.sheet.notes.needed')).max(LIMITS.noteBody) })
const state = reactive({ body: '' })
const saving = ref(false)

async function add() {
  saving.value = true
  try {
    await $api(props.post, { method: 'POST', body: { body: state.body } })
    state.body = ''
    emit('added')
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <UForm
      v-if="canNote"
      :schema="schema"
      :state="state"
      novalidate
      class="space-y-3 print:hidden"
      @submit="add"
    >
      <UFormField
        :label="t('festival.sheet.notes.add')"
        :help="t('festival.sheet.notes.help')"
        name="body"
        required
      >
        <UTextarea
          v-model="state.body"
          :maxlength="LIMITS.noteBody"
          :rows="3"
        />
      </UFormField>
      <UButton
        type="submit"
        :label="t('festival.sheet.notes.save')"
        :loading="saving"
        :disabled="!state.body.trim()"
      />
    </UForm>
    <p
      v-if="!notes.length"
      class="text-muted print:text-black"
    >
      {{ t('festival.sheet.notes.empty') }}
    </p>
    <ul
      v-else
      class="space-y-3"
    >
      <li
        v-for="n in notes"
        :key="n.id"
        class="border-b border-default pb-3 print:border-black"
      >
        <p class="whitespace-pre-line">
          {{ n.body }}
        </p>
        <p class="text-xs text-muted print:text-black">
          {{ [n.author ?? t('festival.sheet.notes.someone'), dateTime(n.createdAt)].join(' · ') }}
        </p>
      </li>
    </ul>
  </div>
</template>
