import {
  computed,
  onScopeDispose,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useLocalStorage } from '@vueuse/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type {
  HomeworkAnswer,
  HomeworkQuestionDto,
  SuggestionsDto,
} from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { recapRoute } from '@/modules/recap/utils/routes';
import { useTaskPermissions } from '@/modules/tasks/composables/useTaskPermissions';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import {
  saveHomeworkAnswer,
  suggestionKeys,
  suggestionsQuery,
} from '@/modules/home/utils/suggestionQueries';

/** Asked a little late, so the server's clock has passed the moment too. */
const RECHECK_DELAY_MS = 5_000;

/** On this device alone, as it only keeps an offer from coming twice. */
const RECAP_OFFER_STORAGE_KEY = 'olauda:recap-offered';

/**
 * Asks, after a lesson the member just had, whether it gave homework. Answering
 * yes saves right away and offers a quiet in-place follow-up to add the task
 * without interrupting members who just wanted to answer.
 *
 * Whoever doesn't know may have been absent, so once their lessons are over,
 * they are offered the recap of the day in the same place, once a day.
 */
export function useHomeworkQuestion(
  isSchoolOver: MaybeRefOrGetter<boolean>,
  today: MaybeRefOrGetter<string>,
) {
  const groupId = useGroupPageId();
  const router = useRouter();
  const userStore = useUserStore();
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

  const offersRecap = ref(false);
  const lastRecapOffer = useLocalStorage(RECAP_OFFER_STORAGE_KEY, '');
  function offerRecap() {
    const offer = `${userStore.user?.id}@${toValue(today)}`;
    if (!toValue(isSchoolOver) || lastRecapOffer.value === offer) return;
    lastRecapOffer.value = offer;
    offersRecap.value = true;
  }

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
    }) => saveHomeworkAnswer(groupId, asked, answer),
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
    // The member may have had another lesson to ask about, and the answer
    // tells what is due in the next one.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: suggestionKeys.all(groupId) }),
  });

  function answer(value: HomeworkAnswer) {
    const asked = question.value;
    if (!asked) return;
    if (value === 'yes' && canCreate.value) {
      pendingAdd.value = asked;
    }
    if (value === 'dismissed') offerRecap();
    answerWrite.mutate({ asked, answer: value });
  }

  function openRecap() {
    void router.push(recapRoute(groupId, [toValue(today)]));
  }

  function dismissRecapOffer() {
    offersRecap.value = false;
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
    offersRecap,
    answer,
    addHomework,
    dismissAddPrompt,
    openRecap,
    dismissRecapOffer,
  };
}
