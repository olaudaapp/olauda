<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { PrivateIcon } from '@/common/icons';

/**
 * Checks a task off in a list. Like a like button, it has the number below it
 * of everyone who did so, and the member's own check counts at once. A private
 * task, which nobody else can complete, has a lock in its place.
 */
const props = defineProps<{
  taskTitle: string;
  isChecked: boolean;
  /** Left out where the group isn't told. */
  completedByOthers?: number;
  isPrivate: boolean;
}>();

defineEmits<{ (e: 'change'): void }>();

const { t } = useI18n();
const descriptionId = useId();

const completedCount = computed(() =>
  props.completedByOthers === undefined
    ? 0
    : props.completedByOthers + Number(props.isChecked),
);

const description = computed(() => {
  if (props.isPrivate) return t('tasks.private');
  const count = props.completedByOthers;
  if (!count) return undefined;
  return props.isChecked
    ? t('tasks.completions.count_with_you', { count }, count)
    : t('tasks.completions.count', { count }, count);
});
</script>

<template>
  <BaseTooltip :content="description" placement="bottom">
    <span class="relative flex">
      <BaseCheckbox
        class="js-checkbox"
        :aria-label="t('tasks.fields.completed', { title: taskTitle })"
        :aria-describedby="description && descriptionId"
        :checked="isChecked"
        @change="$emit('change')"
      />
      <span v-if="description" :id="descriptionId" class="sr-only">{{
        description
      }}</span>

      <!-- Stands on the line of the text beside it. -->
      <PrivateIcon
        v-if="isPrivate"
        :size="16"
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-0 top-6.25 mx-auto text-on-ghost-muted"
      />

      <!-- Just low enough that the digits never roll beneath the box, and no
           lower, or the number reads as part of the line beside it. A press
           goes through to the checkbox, whose label reaches down here. -->
      <Transition v-else name="dissolve">
        <span
          v-if="completedCount"
          aria-hidden="true"
          class="pointer-events-none absolute inset-x-0 top-6 flex justify-center text-xs font-semibold transition-colors duration-240 ease-out"
          :class="isChecked ? 'text-on-ghost' : 'text-on-ghost-muted'"
        >
          <BaseNumericText :value="completedCount" />
        </span>
      </Transition>
    </span>
  </BaseTooltip>
</template>
