<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import { CalendarClock, Sparkles } from '@lucide/vue';
import api, { unwrap } from '@/api/client';
import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import type {
  AnnouncementSuggestionDto,
  CreateAnnouncementDto,
} from '@/api/schema';
import { useGroups } from '@/modules/groups/composables/useGroups';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import { ANNOUNCEMENT_MAX_CHARS } from '@/modules/announcements/types';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

const SUGGESTION_DEBOUNCE_MS = 500;
const SUGGESTION_MIN_CHARS = 8;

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
const submitting = publish.isPending;

const contentError = ref('');
const submitError = ref('');

const suggestion = ref<AnnouncementSuggestionDto>({
  suggestImportant: false,
  suggestScheduleChange: false,
});

let suggestionTimer: ReturnType<typeof setTimeout> | undefined;
let suggestionSeq = 0;

function resetSuggestions() {
  clearTimeout(suggestionTimer);
  suggestionSeq++;
  suggestion.value = { suggestImportant: false, suggestScheduleChange: false };
}

function scheduleSuggestionCheck() {
  clearTimeout(suggestionTimer);
  const text = annContent.value.trim();
  if (text.length < SUGGESTION_MIN_CHARS) {
    suggestion.value = {
      suggestImportant: false,
      suggestScheduleChange: false,
    };
    return;
  }

  const seq = ++suggestionSeq;
  const target = groupId.value;
  const important = annImportant.value;

  suggestionTimer = setTimeout(() => {
    void (async () => {
      try {
        const result = await unwrap(
          api.POST('/groups/{group_id}/admin/announcements/suggestions', {
            params: { path: { group_id: target } },
            body: { content: text, important },
          }),
        );
        if (seq === suggestionSeq) {
          suggestion.value = result;
        }
      } catch {
        // Suggestions are advisory; stay silent when unavailable.
      }
    })();
  }, SUGGESTION_DEBOUNCE_MS);
}

const contentInputRef = ref<{ focus: () => void } | null>(null);

watch(annContent, () => {
  contentError.value = '';
  scheduleSuggestionCheck();
});

watch(annImportant, (important) => {
  if (important) {
    suggestion.value = { ...suggestion.value, suggestImportant: false };
  } else {
    scheduleSuggestionCheck();
  }
});

watch(groupId, () => {
  resetSuggestions();
  scheduleSuggestionCheck();
});

onBeforeUnmount(() => clearTimeout(suggestionTimer));

function openScheduleForChange() {
  emit('cancel');
  void router.push({
    name: 'group-schedule',
    params: { groupId: groupId.value },
  });
}

onMounted(() => {
  contentInputRef.value?.focus();
});

async function submit() {
  contentError.value = '';
  submitError.value = '';

  if (!annContent.value.trim()) {
    contentError.value = t('announcements.errors.text_missing');
    return;
  }

  try {
    await publish.mutateAsync({
      target: groupId.value,
      body: { content: annContent.value.trim(), important: annImportant.value },
    });
    emit('success');
  } catch (e: unknown) {
    submitError.value = apiErrorMessage(e, t('announcements.errors.publish'));
  }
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

        <div
          v-if="suggestion.suggestImportant && !annImportant"
          class="flex items-center justify-between gap-3 rounded-xl bg-ghost-hover px-3.5 py-2.5 text-sm text-on-ghost"
        >
          <span class="flex items-center gap-2 min-w-0">
            <Sparkles
              :size="16"
              class="shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>{{ t('announcements.suggestions.important') }}</span>
          </span>
          <BaseButton
            variant="ghost"
            size="sm"
            class="shrink-0"
            @click="annImportant = true"
          >
            {{ t('announcements.actions.mark_important') }}
          </BaseButton>
        </div>

        <div
          v-if="suggestion.suggestScheduleChange"
          class="flex items-center justify-between gap-3 rounded-xl bg-ghost-hover px-3.5 py-2.5 text-sm text-on-ghost"
        >
          <span class="flex items-center gap-2 min-w-0">
            <CalendarClock
              :size="16"
              class="shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>{{ t('announcements.suggestions.schedule_change') }}</span>
          </span>
          <BaseButton
            variant="ghost"
            size="sm"
            class="shrink-0"
            @click="openScheduleForChange"
          >
            {{ t('announcements.actions.open_schedule') }}
          </BaseButton>
        </div>
      </BaseFormContent>
    </template>

    <template #action-text>
      {{ t('common.actions.add') }}
    </template>
  </BaseModal>
</template>
