<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import ScheduleSuggestedChanges from '@/modules/schedule/components/ScheduleSuggestedChanges.vue';
import { useSuggestedChangeEntry } from '@/modules/schedule/composables/useSuggestedChangeEntry';
import type { SuggestedChanges } from '@/modules/schedule/types';

/**
 * Asks to enter the changes of the schedule an announcement tells of: in its
 * place where they say it all, and beside it otherwise.
 */
const props = defineProps<{
  groupId: string;
  /** Null while there is nothing to ask. */
  changes: SuggestedChanges | null;
  publishing: boolean;
}>();

const emit = defineEmits<{
  entered: [changes: SuggestedChanges];
  /** Publishes the announcement without entering anything. */
  publish: [];
  cancel: [];
}>();

const { t } = useI18n();
const entry = useSuggestedChangeEntry();
const error = ref('');

/** Kept while the sheet closes, so it does not empty before it is gone. */
const shown = ref<SuggestedChanges | null>(null);
watch(
  () => props.changes,
  (changes) => {
    if (!changes) return;
    shown.value = changes;
    error.value = '';
  },
  { immediate: true },
);

const texts = computed(() =>
  shown.value?.replacesAnnouncement
    ? {
        title: t('announcements.suggestions.schedule_changes.title_instead'),
        submit: t('announcements.actions.add_changes'),
        publish: t('announcements.actions.publish_anyway'),
      }
    : {
        title: t('announcements.suggestions.schedule_changes.title_too'),
        submit: t('announcements.actions.add_changes_and_publish'),
        publish: t('announcements.actions.publish_only'),
      },
);

async function enter() {
  const { changes, groupId } = props;
  if (!changes) return;
  error.value = '';
  try {
    await entry.mutateAsync({ groupId, changes });
    emit('entered', changes);
  } catch (e: unknown) {
    error.value = apiErrorMessage(e, t('schedule.errors.save_change'));
  }
}
</script>

<template>
  <BaseModal
    :title="texts.title"
    :submit-text="texts.submit"
    :cancel-text="texts.publish"
    :open="changes !== null"
    sheet
    :submit="enter"
    :cancel="() => emit('publish')"
    :loading="entry.isPending.value || publishing"
    :error="error"
    @cancel="emit('cancel')"
  >
    <template #content>
      <ScheduleSuggestedChanges v-if="shown" :changes="shown" />
    </template>
  </BaseModal>
</template>
