<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import type { BlockDuration } from '@/modules/admin/types';
import {
  networkInputProblem,
  surroundingNetwork,
  type NetworkInputProblem,
} from '@/modules/admin/utils/networkInput';

const props = defineProps<{
  open: boolean;
  /** What to start with, such as a network that attacks. */
  initialNetwork: string;
  loading: boolean;
  /** Resolves what kept it from being blocked, or null once it is. */
  block: (network: string, duration: BlockDuration) => Promise<string | null>;
}>();

const emit = defineEmits<{ close: [] }>();

const PROBLEMS: Record<NetworkInputProblem, string> = {
  invalid: 'Enter an IP address or a network such as 203.0.113.0/24.',
  too_wide: 'Enter a narrower network: at least /16 for IPv4 and /32 for IPv6.',
};
const DURATIONS: { value: BlockDuration; label: string }[] = [
  { value: 'hour', label: '1 hour' },
  { value: 'day', label: '1 day' },
  { value: 'week', label: '1 week' },
  { value: 'month', label: '30 days' },
  { value: 'permanent', label: 'Until unblocked' },
];

const network = ref(props.initialNetwork);
const duration = ref<BlockDuration>('day');
// The problem shows once the admin tried to block, not while typing.
const attempted = ref(false);
const refusal = ref('');

const problem = computed(() => networkInputProblem(network.value));
const error = computed(() =>
  attempted.value && problem.value ? PROBLEMS[problem.value] : '',
);
const wider = computed(() => surroundingNetwork(network.value));

async function submit() {
  attempted.value = true;
  if (problem.value || props.loading) return;
  refusal.value =
    (await props.block(network.value.trim(), duration.value)) ?? '';
  if (!refusal.value) emit('close');
}

const input = useTemplateRef('input');
onMounted(() => {
  if (!props.initialNetwork) input.value?.focus();
});
</script>

<template>
  <BaseModal
    title="Block Network"
    submit-text="Block"
    danger
    narrow
    :open="open"
    :submit="submit"
    :loading="loading"
    @cancel="emit('close')"
  >
    <template #content>
      <BaseFormContent :error="refusal">
        <p class="type-secondary">
          Nobody can sign in or sign up from it. Who is signed in already stays
          signed in.
        </p>
        <BaseFormGroup
          id="network-block-network"
          label="Address or Network"
          :error="error"
        >
          <BaseInput
            id="network-block-network"
            ref="input"
            v-model="network"
            class="font-mono"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            placeholder="203.0.113.0/24"
          />
          <p v-if="wider" class="mt-1.5 text-sm">
            <BaseLink inline @click="network = wider"
              >Block All of {{ wider }}</BaseLink
            >
          </p>
        </BaseFormGroup>
        <BaseFormGroup id="network-block-duration" label="Duration">
          <BaseSelect
            id="network-block-duration"
            :model-value="duration"
            :options="DURATIONS"
            @update:model-value="(value) => (duration = value as BlockDuration)"
          />
        </BaseFormGroup>
      </BaseFormContent>
    </template>
  </BaseModal>
</template>
