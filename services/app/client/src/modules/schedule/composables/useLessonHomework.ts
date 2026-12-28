import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { HomeworkQuestionDto, LessonHomeworkDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import {
  lessonHomeworkQuery,
  saveHomeworkAnswer,
  suggestionKeys,
} from '@/modules/home/utils/suggestionQueries';
import type { Lesson } from '@/modules/schedule/types';

/**
 * What the group knows about the homework due in a lesson, beyond the tasks it
 * has for it, with the question to a member who can tell. Nothing for a lesson
 * no homework can be due in anymore, which `isOpen` says.
 */
export function useLessonHomework(
  lesson: MaybeRefOrGetter<Lesson>,
  date: MaybeRefOrGetter<string>,
  isOpen: MaybeRefOrGetter<boolean>,
) {
  const groupId = useGroupPageId();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { t } = useI18n();

  const query = useQuery(
    computed(() => {
      const { id, _originalId } = toValue(lesson);
      return {
        ...lessonHomeworkQuery(groupId, _originalId ?? id, toValue(date)),
        enabled: toValue(isOpen),
      };
    }),
  );
  const known = computed(() =>
    toValue(isOpen) ? query.data.value : undefined,
  );

  const answerWrite = useMutation({
    mutationFn: ({
      asked,
      gaveHomework,
    }: {
      asked: HomeworkQuestionDto;
      gaveHomework: boolean;
    }) => saveHomeworkAnswer(groupId, asked, gaveHomework ? 'yes' : 'no'),
    onMutate: ({ gaveHomework }) => {
      const { id, _originalId } = toValue(lesson);
      const queryKey = suggestionKeys.lessonHomework(
        groupId,
        _originalId ?? id,
        toValue(date),
      );
      void queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<LessonHomeworkDto>(queryKey);
      queryClient.setQueryData<LessonHomeworkDto>(queryKey, {
        homework: gaveHomework ? 'missing' : 'settled',
        question: null,
      });
      return { queryKey, previous };
    },
    onError: (error, _answer, context) => {
      if (context) queryClient.setQueryData(context.queryKey, context.previous);
      toast.error(
        apiErrorMessage(error, t('home.errors.answer_homework_question')),
      );
    },
    // Home may ask about the same lesson.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all(groupId) }),
  });

  function answer(gaveHomework: boolean) {
    const asked = known.value?.question;
    if (asked) answerWrite.mutate({ asked, gaveHomework });
  }

  return {
    checking: computed(() => toValue(isOpen) && query.isPending.value),
    homework: computed(() => known.value?.homework ?? 'unknown'),
    isAsked: computed(() => !!known.value?.question),
    answer,
  };
}
