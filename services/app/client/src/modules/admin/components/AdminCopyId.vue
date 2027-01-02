<script setup lang="ts">
import { useToast } from '@/common/composables/useToast';
import { CopyIcon } from '@/common/icons';

const props = defineProps<{ id: string }>();

const toast = useToast();

async function copy() {
  try {
    await navigator.clipboard.writeText(props.id);
    toast('ID copied.');
  } catch {
    toast.error('Couldn’t copy the ID.');
  }
}
</script>

<template>
  <button
    type="button"
    class="inline-flex max-w-full items-center gap-1.5 text-xs hover-brighten max-md:min-h-9"
    aria-label="Copy ID"
    @click="copy"
  >
    <span class="truncate font-mono">{{ id }}</span>
    <CopyIcon :size="16" class="shrink-0" aria-hidden="true" />
  </button>
</template>
