import { computed, onScopeDispose, watch } from 'vue';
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
} from '@/modules/overview/utils/suggestionQueries';

/** Asked a little late, so the server's clock has passed the moment too. */
const RECHECK_DELAY_MS = 5_000;

/**
 * Asks, after a lesson the member just had, whether it gave homework. Any
 * answer hides the question at once. Adding the homework answers yes and
 * opens a new homework task for the lesson's course, due when it meets next.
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
    onError: (error, _, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
      toast.error(
        apiErrorMessage(error, t('overview.errors.answer_homework_question')),
      );
    },
    // The member may have had another lesson to ask about.
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  function answer(value: HomeworkAnswer) {
    const asked = question.value;
    if (asked) answerWrite.mutate({ asked, answer: value });
  }

  function addHomework() {
    const asked = question.value;
    if (!asked) return;
    answerWrite.mutate({ asked, answer: 'yes' });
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

  return { question, canAddHomework: canCreate, answer, addHomework };
}
