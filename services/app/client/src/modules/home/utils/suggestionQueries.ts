import { queryOptions, type InvalidateQueryFilters } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { HomeworkAnswer, HomeworkQuestionDto } from '@/api/schema';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

/** What a group suggests and knows about homework sits below its `suggestions` topic. */
export const suggestionKeys = {
  all: (groupId: string) => groupKeys.topic(groupId, 'suggestions'),
  current: (groupId: string) =>
    [...suggestionKeys.all(groupId), 'current'] as const,
  lessonHomework: (groupId: string, lessonId: string, date: string) =>
    [
      ...suggestionKeys.all(groupId),
      'lesson-homework',
      lessonId,
      date,
    ] as const,
};

/** Every group's suggestions, which forgetting what they learned changes at once. */
export const everyGroupsSuggestions: InvalidateQueryFilters = {
  predicate: ({ queryKey: [root, , topic] }) =>
    root === groupKeys.all[0] && topic === 'suggestions',
};

export const suggestionsQuery = (groupId: string) =>
  queryOptions({
    queryKey: suggestionKeys.current(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/suggestions', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

/** What is known about the homework due in a lesson on a YYYY-MM-DD day. */
export const lessonHomeworkQuery = (
  groupId: string,
  lessonId: string,
  date: string,
) =>
  queryOptions({
    queryKey: suggestionKeys.lessonHomework(groupId, lessonId, date),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/suggestions/lesson-homework', {
          params: { path: { group_id: groupId }, query: { lessonId, date } },
          signal,
        }),
      ),
  });

/** Answers whether the lesson asked about gave homework. */
export const saveHomeworkAnswer = (
  groupId: string,
  { lessonId, lessonDate }: HomeworkQuestionDto,
  answer: HomeworkAnswer,
) =>
  unwrap(
    api.PUT('/groups/{group_id}/suggestions/homework-answer', {
      params: { path: { group_id: groupId } },
      body: { lessonId, lessonDate, answer },
    }),
  );
