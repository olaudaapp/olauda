import { computed, onScopeDispose, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type {
  HomeworkAnswer,
  HomeworkQuestionDto,
  SuggestionsDto,
} from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useTaskPermissions } from '@/modules/tasks/composables/useTaskPermissions';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import {
  suggestionKeys,
  suggestionsQuery,
} from '@/modules/home/utils/suggestionQueries';

/** Asked a little late, so the server's clock has passed the moment too. */
const RECHECK_DELAY_MS = 5_000;

/**
 * Asks, after a lesson the member just had, whether it gave homework. Answering
 * yes saves right away and offers a quiet in-place follow-up to add the task
 * without interrupting members who just wanted to answer.
 */
export function useHomeworkQuestion() {
  const groupId = useGroupPageId();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { t } = useI18n();
  const { canCreate } = useTaskPermissions(groupId);
  const taskFormModal = useTaskFormModal();
  const queryKey = suggestionKeys.current(groupId);

  const suggestions = useQuery(suggestionsQuery(groupId));
  const question = computed(
    () => suggestions.data.value?.homeworkQuestion ?? null,
  );
  const pendingAdd = ref<HomeworkQuestionDto | null>(null);

  // A lesson ending changes the question, and nothing announces it.
  let recheckTimer: ReturnType<typeof setTimeout> | undefined;
  watch(
    () => suggestions.data.value?.recheckAt,
    (recheckAt) => {
      clearTimeout(recheckTimer);
      if (!recheckAt) return;
      const delay =
        Math.max(0, Date.parse(recheckAt) - Date.now()) + RECHECK_DELAY_MS;
      recheckTimer = setTimeout(
        () => void queryClient.invalidateQueries({ queryKey }),
        delay,
      );
    },
    { immediate: true },
  );
  onScopeDispose(() => clearTimeout(recheckTimer));

  const answerWrite = useMutation({
    mutationFn: ({
      asked,
      answer,
    }: {
      asked: HomeworkQuestionDto;
      answer: HomeworkAnswer;
    }) =>
      unwrap(
        api.PUT('/groups/{group_id}/suggestions/homework-answer', {
          params: { path: { group_id: groupId } },
          body: {
            lessonId: asked.lessonId,
            lessonDate: asked.lessonDate,
            answer,
          },
        }),
      ),
    onMutate: () => {
      void queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<SuggestionsDto>(queryKey);
      queryClient.setQueryData<SuggestionsDto>(
        queryKey,
        (current) => current && { ...current, homeworkQuestion: null },
      );
      return { previous };
    },
    onError: (error, { asked }, context) => {
      if (pendingAdd.value?.lessonId === asked.lessonId) {
        pendingAdd.value = null;
      }
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      toast.error(
        apiErrorMessage(error, t('home.errors.answer_homework_question')),
      );
    },
    // The member may have had another lesson to ask about.
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  function answer(value: HomeworkAnswer) {
    const asked = question.value;
    if (!asked) return;
    if (value === 'yes' && canCreate.value) {
      pendingAdd.value = asked;
    }
    answerWrite.mutate({ asked, answer: value });
  }

  function addHomework() {
    const asked = pendingAdd.value;
    if (!asked) return;
    pendingAdd.value = null;
    taskFormModal.openNew(groupId, {
      category: 'assignment',
      local: true,
      prefill: {
        type: 'homework',
        subjectId: asked.subjectId,
        courseId: asked.courseId ?? undefined,
        dueDate: asked.nextLessonDate ?? undefined,
      },
    });
  }

  function dismissAddPrompt() {
    pendingAdd.value = null;
  }

  return {
    question,
    pendingAdd,
    answer,
    addHomework,
    dismissAddPrompt,
  };
}
