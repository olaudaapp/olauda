<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useEventListener } from '@vueuse/core';
import { Check, Copy, Download } from '@lucide/vue';
import { useToast } from '@/common/composables/useToast';

const props = defineProps<{
  codes: string[];
}>();

const emit = defineEmits<{
  done: [];
}>();

const { t } = useI18n();
const toast = useToast();

const FILE_NAME = 'olauda-recovery-codes.txt';
const COPIED_FEEDBACK_MS = 2000;

const copied = ref(false);
const saved = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | null = null;

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer);
});

const fileContent = computed(() =>
  [t('account.recovery_codes.file_header'), '', ...props.codes, ''].join('\n'),
);

// The codes are shown only now; closing the page before they are stored
// asks first, as far as the browser lets a page ask.
useEventListener(window, 'beforeunload', (event: BeforeUnloadEvent) => {
  if (!saved.value) event.preventDefault();
});

async function copyCodes() {
  try {
    await navigator.clipboard.writeText(props.codes.join('\n'));
    copied.value = true;
    saved.value = true;
    if (copiedTimer) clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      copied.value = false;
      copiedTimer = null;
    }, COPIED_FEEDBACK_MS);
  } catch {
    toast.error(t('account.errors.copy_recovery_codes'));
  }
}

function downloadCodes() {
  const url = URL.createObjectURL(
    new Blob([fileContent.value], { type: 'text/plain;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  saved.value = true;
  // Firefox starts the download after the click handler; revoking right away
  // would cancel it.
  setTimeout(() => URL.revokeObjectURL(url));
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm/relaxed text-on-ghost-muted m-0!">
      {{ t('account.recovery_codes.description') }}
    </p>

    <ul
      class="grid grid-cols-2 gap-x-6 gap-y-2 p-4 m-0 list-none bg-surface border border-ghost-border rounded-lg shadow-input"
      :aria-label="t('account.recovery_codes.title')"
    >
      <li
        v-for="code in props.codes"
        :key="code"
        class="font-mono text-sm text-on-ghost tracking-wider text-center select-all"
      >
        {{ code }}
      </li>
    </ul>

    <BaseRow justify="end">
      <BaseButton
        variant="ghost"
        :icon="copied ? Check : Copy"
        @click="copyCodes"
      >
        {{ copied ? t('common.states.copied') : t('common.actions.copy') }}
      </BaseButton>
      <BaseButton variant="ghost" :icon="Download" @click="downloadCodes">
        {{ t('common.actions.download') }}
      </BaseButton>
    </BaseRow>

    <BaseCheckbox v-model="saved">
      {{ t('account.recovery_codes.saved') }}
    </BaseCheckbox>

    <BaseButton variant="action" full :disabled="!saved" @click="emit('done')">
      {{ t('common.actions.done') }}
    </BaseButton>
  </div>
</template>
