<!-- The buttons modules add to a shell's top bar (core.shell-tool), such as Send feedback, for the
     viewer and this shell. Each is the module's own component, given the shell it stands in. -->
<script setup lang="ts">
import type { ShellName } from '../../shared/navigation'

const props = defineProps<{ shell: ShellName }>()
const { data } = await useNavigation(props.shell)
const tools = computed(() => (data.value?.tools ?? []).map(tool => ({ id: tool.id, component: resolveComponent(tool.component) })))
</script>

<template>
  <component
    :is="tool.component"
    v-for="tool in tools"
    :key="tool.id"
    :shell="shell"
  />
</template>
