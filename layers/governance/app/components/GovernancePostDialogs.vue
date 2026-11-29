<!-- The dialogues a body's post rows open (part 5): a new post, edit a post, record a term and end
     one. A screen calls them through the ref and refreshes on `saved`. -->
<script setup lang="ts">
import type { Holder } from '../../server/committee'
import type { PostRow } from '../../shared/governance'
import type { EndingTerm } from './GovernanceEndTermDialog.vue'

const emit = defineEmits<{ saved: [] }>()
const adding = ref<string | null>(null)
const editing = ref<PostRow | null>(null)
const recording = ref<PostRow | null>(null)
const ending = ref<EndingTerm | null>(null)
const opened = (target: Ref<unknown>) => computed({ get: () => !!target.value, set: (v) => { if (!v) target.value = null } })
const addOpen = opened(adding)
const editOpen = opened(editing)
const recordOpen = opened(recording)
const endOpen = opened(ending)

defineExpose({
  add: (bodyId: string) => { adding.value = bodyId },
  edit: (post: PostRow) => { editing.value = post },
  record: (post: PostRow) => { recording.value = post },
  end: (post: PostRow, h: Pick<Holder, 'termId' | 'name' | 'startsOn' | 'lastDay'>) => { ending.value = { termId: h.termId, name: h.name, post: post.name, startsOn: h.startsOn, endsOn: h.lastDay } },
})
</script>

<template>
  <GovernancePostDialog
    v-model:open="addOpen"
    :body-id="adding ?? ''"
    @saved="emit('saved')"
  />
  <GovernancePostDialog
    v-model:open="editOpen"
    :body-id="editing?.bodyId ?? ''"
    :post="editing ?? undefined"
    @saved="emit('saved')"
  />
  <GovernanceTermDialog
    v-model:open="recordOpen"
    :post="recording"
    @saved="emit('saved')"
  />
  <GovernanceEndTermDialog
    v-model:open="endOpen"
    :term="ending"
    @saved="emit('saved')"
  />
</template>
