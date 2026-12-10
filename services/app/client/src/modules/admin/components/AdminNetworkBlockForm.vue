<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Ban } from '@lucide/vue';
import type { BlockDuration } from '@/modules/admin/types';
import { BLOCK_DURATIONS } from '@/modules/admin/composables/useNetworkBlocks';
import { networkInputProblem } from '@/modules/admin/utils/networkInput';

const props = defineProps<{
  /** What the form starts with, such as a network picked from the anomalies. */
  initialNetwork?: string;
  blocking: boolean;
  /** Resolves whether the block holds, which clears the form. */
  submit: (network: string, duration: BlockDuration) => Promise<boolean>;
}>();

const { t } = useI18n();

const network = ref(props.initialNetwork ?? '');
const duration = ref<BlockDuration>('day');
// The problem shows once the admin tried to block, not while typing.
const attempted = ref(false);

const problem = computed(() => networkInputProblem(network.value));
const error = computed(() =>
  attempted.value && problem.value
    ? t(`admin.network_blocks.errors.network_${problem.value}`)
    : '',
);

const durationOptions = computed(() =>
  BLOCK_DURATIONS.map((value) => ({
    value,
    label: t(`admin.network_blocks.options.${value}`),
  })),
);

function isBlockDuration(value: string): value is BlockDuration {
  return BLOCK_DURATIONS.some((d) => d === value);
}

function onDurationChange(value: string) {
  if (isBlockDuration(value)) duration.value = value;
}

async function onSubmit() {
  attempted.value = true;
  if (problem.value || props.blocking) return;
  if (await props.submit(network.value.trim(), duration.value)) {
    network.value = '';
    attempted.value = false;
  }
}
</script>

<template>
  <form
    class="flex flex-col gap-2 sm:flex-row sm:items-start"
    novalidate
    @submit.prevent="onSubmit"
  >
    <BaseFormGroup id="network-block-input" :error="error" class="sm:flex-1">
      <BaseInput
        id="network-block-input"
        v-model="network"
        class="font-mono"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        :placeholder="t('admin.network_blocks.fields.network.placeholder')"
        :aria-label="t('admin.network_blocks.fields.network.label')"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? 'network-block-input-error' : undefined"
      />
    </BaseFormGroup>
    <div class="sm:w-44">
      <BaseSelect
        :model-value="duration"
        :options="durationOptions"
        :title="t('admin.network_blocks.fields.duration')"
        :name="t('admin.network_blocks.fields.duration')"
        @update:model-value="onDurationChange"
      />
    </div>
    <BaseButton type="submit" variant="danger" :icon="Ban" :loading="blocking">
      {{ t('admin.network_blocks.actions.block') }}
    </BaseButton>
  </form>
</template>
