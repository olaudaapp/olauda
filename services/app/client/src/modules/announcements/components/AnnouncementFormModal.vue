<script setup lang="ts">
import { computed, ref, onMounted, shallowRef, watch } from 'vue';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import type { CreateAnnouncementDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { haptic } from '@/common/utils/haptics';
import { useGroups } from '@/modules/groups/composables/useGroups';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import { ANNOUNCEMENT_MAX_CHARS } from '@/modules/announcements/types';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import type { SuggestedChanges } from '@/modules/schedule/types';
import { useFormCancel } from '@/shell/composables/useFormCancel';
import AnnouncementScheduleChangesModal from './AnnouncementScheduleChangesModal.vue';

const SUGGESTION_MIN_CHARS = 8;

const { t } = useI18n();
const toast = useToast();

const props = defineProps<{
  groupId: string;
  local?: boolean;
  open: boolean;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'success'): void;
}>();

const { userGroups } = useGroups();
const groupId = ref(props.groupId);

const annContent = ref('');
const annImportant = ref(false);

const queryClient = useQueryClient();
const publish = useMutation({
  mutationFn: ({
    target,
    body,
  }: {
    target: string;
    body: CreateAnnouncementDto;
  }) =>
    unwrap(
      api.POST('/groups/{group_id}/admin/announcements', {
        params: { path: { group_id: target } },
        body,
      }),
    ),
  onSuccess: (_, { target }) =>
    queryClient.invalidateQueries({
      queryKey: groupKeys.topic(target, 'announcements'),
    }),
});

const checkingSuggestion = ref(false);
/** What the announcement changes about the schedule, while that is asked. */
const suggestedChanges = shallowRef<SuggestedChanges | null>(null);
const suggestsImportant = ref(false);
const submitting = computed(
  () => checkingSuggestion.value || publish.isPending.value,
);

const contentError = ref('');
const submitError = ref('');

const contentInputRef = ref<{ focus: () => void } | null>(null);

watch(annContent, () => {
  contentError.value = '';
});

const requestCancel = useFormCancel(
  () => annContent.value.trim() !== '',
  () => emit('cancel'),
);

onMounted(() => {
  contentInputRef.value?.focus();
});

async function publishAnnouncement(important: boolean) {
  const trimmed = annContent.value.trim();
  try {
    await publish.mutateAsync({
      target: groupId.value,
      body: { content: trimmed, important },
    });
    emit('success');
  } catch (e: unknown) {
    submitError.value = apiErrorMessage(e, t('announcements.errors.publish'));
  }
}

async function submit() {
  contentError.value = '';
  submitError.value = '';

  const trimmed = annContent.value.trim();
  if (!trimmed) {
    contentError.value = t('announcements.errors.text_missing');
    haptic('error');
    return;
  }

  if (trimmed.length >= SUGGESTION_MIN_CHARS) {
    checkingSuggestion.value = true;
    try {
      const result = await unwrap(
        api.POST('/groups/{group_id}/admin/announcements/suggestions', {
          params: { path: { group_id: groupId.value } },
          body: { content: trimmed, important: annImportant.value },
        }),
      );

      if (result.scheduleChanges) {
        suggestedChanges.value = result.scheduleChanges;
        return;
      }
      if (result.suggestImportant && !annImportant.value) {
        suggestsImportant.value = true;
        return;
      }
    } catch {
      // Suggestions are advisory; publish directly if unavailable.
    } finally {
      checkingSuggestion.value = false;
    }
  }

  await publishAnnouncement(annImportant.value);
}

/** The changes say it all, or the announcement is still published beside them. */
async function onChangesEntered({
  lessons,
  replacesAnnouncement,
}: SuggestedChanges) {
  suggestedChanges.value = null;
  if (!replacesAnnouncement) {
    await publishAnnouncement(annImportant.value);
    return;
  }
  haptic('success');
  toast(t('announcements.success.add_changes', lessons.length));
  emit('cancel');
}

async function publishMarked() {
  suggestsImportant.value = false;
  annImportant.value = true;
  await publishAnnouncement(true);
}

async function publishAnyway() {
  suggestedChanges.value = null;
  suggestsImportant.value = false;
  await publishAnnouncement(annImportant.value);
}
</script>

<template>
  <BaseModal
    :submit-text="t('common.actions.add')"
    :open="open"
    :submit="submit"
    :loading="submitting"
    header-actions
    @cancel="requestCancel"
  >
    <template #title>
      <span class="flex items-center gap-2 min-w-0">
        <span class="shrink-0">{{ t('announcements.form.title') }}</span>
        <GroupSelect
          v-if="userGroups.length > 1 && !local"
          v-model="groupId"
          permission="manage_announcements"
        />
      </span>
    </template>

    <template #content>
      <BaseFormContent :error="submitError">
        <BaseFormGroup
          id="announcement-content-input"
          :label="t('announcements.form.text.label')"
          required
          :error="contentError"
        >
          <BaseInput
            id="announcement-content-input"
            ref="contentInputRef"
            v-model="annContent"
            :placeholder="t('announcements.form.text.placeholder')"
            :maxlength="ANNOUNCEMENT_MAX_CHARS"
          />
        </BaseFormGroup>

        <BaseSwitchRow
          v-model="annImportant"
          :label="t('announcements.important')"
        />
      </BaseFormContent>
    </template>
  </BaseModal>

  <AnnouncementScheduleChangesModal
    :group-id="groupId"
    :changes="suggestedChanges"
    :publishing="submitting"
    @entered="onChangesEntered"
    @publish="publishAnyway"
    @cancel="suggestedChanges = null"
  />

  <BaseModal
    :title="t('announcements.suggestions.important.title')"
    :submit-text="t('announcements.actions.mark_important')"
    :cancel-text="t('announcements.actions.publish_anyway')"
    :open="suggestsImportant"
    sheet
    :submit="publishMarked"
    :cancel="publishAnyway"
    :loading="submitting"
    @cancel="suggestsImportant = false"
  >
    <template #content>
      <p class="mb-2">
        {{ t('announcements.suggestions.important.description') }}
      </p>
    </template>
  </BaseModal>
</template>
