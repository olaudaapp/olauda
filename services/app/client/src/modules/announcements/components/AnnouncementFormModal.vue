<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import type { CreateAnnouncementDto } from '@/api/schema';
import { haptic } from '@/common/utils/haptics';
import { useGroups } from '@/modules/groups/composables/useGroups';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import { ANNOUNCEMENT_MAX_CHARS } from '@/modules/announcements/types';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

const SUGGESTION_MIN_CHARS = 8;

type PendingSuggestion = 'schedule_change' | 'important' | null;

const { t } = useI18n();
const router = useRouter();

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
const pendingSuggestion = ref<PendingSuggestion>(null);
const submitting = computed(
  () => checkingSuggestion.value || publish.isPending.value,
);

const contentError = ref('');
const submitError = ref('');

const contentInputRef = ref<{ focus: () => void } | null>(null);

watch(annContent, () => {
  contentError.value = '';
});

function openScheduleForChange() {
  pendingSuggestion.value = null;
  emit('cancel');
  void router.push({
    name: 'group-schedule',
    params: { groupId: groupId.value },
  });
}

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

      if (result.suggestScheduleChange) {
        pendingSuggestion.value = 'schedule_change';
        return;
      }
      if (result.suggestImportant && !annImportant.value) {
        pendingSuggestion.value = 'important';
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

async function acceptSuggestion() {
  if (pendingSuggestion.value === 'schedule_change') {
    openScheduleForChange();
    return;
  }
  pendingSuggestion.value = null;
  annImportant.value = true;
  await publishAnnouncement(true);
}

async function publishAnyway() {
  pendingSuggestion.value = null;
  await publishAnnouncement(annImportant.value);
}
</script>

<template>
  <BaseModal
    :open="open"
    :submit="submit"
    :loading="submitting"
    header-actions
    @cancel="$emit('cancel')"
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
        <BaseFormGroup id="announcement-content-input" :error="contentError">
          <BaseLabel for="announcement-content-input" required>{{
            t('announcements.form.text.label')
          }}</BaseLabel>
          <BaseInput
            id="announcement-content-input"
            ref="contentInputRef"
            v-model="annContent"
            :placeholder="t('announcements.form.text.placeholder')"
            :maxlength="ANNOUNCEMENT_MAX_CHARS"
            :aria-describedby="
              contentError ? 'announcement-content-input-error' : undefined
            "
          />
        </BaseFormGroup>

        <BaseSwitchRow
          v-model="annImportant"
          :label="t('announcements.important')"
        />
      </BaseFormContent>
    </template>

    <template #action-text>
      {{ t('common.actions.add') }}
    </template>
  </BaseModal>

  <BaseModal
    :open="pendingSuggestion !== null"
    sheet
    :submit="acceptSuggestion"
    :cancel="publishAnyway"
    :loading="submitting"
    @cancel="pendingSuggestion = null"
  >
    <template #title>
      {{
        pendingSuggestion === 'schedule_change'
          ? t('announcements.suggestions.schedule_change_title')
          : t('announcements.suggestions.important_title')
      }}
    </template>

    <template #content>
      <p class="mt-0 mb-2">
        {{
          pendingSuggestion === 'schedule_change'
            ? t('announcements.suggestions.schedule_change')
            : t('announcements.suggestions.important')
        }}
      </p>
    </template>

    <template #action-text>
      {{
        pendingSuggestion === 'schedule_change'
          ? t('announcements.actions.open_schedule')
          : t('announcements.actions.mark_important')
      }}
    </template>

    <template #cancel-text>
      {{ t('announcements.actions.publish_anyway') }}
    </template>
  </BaseModal>
</template>
