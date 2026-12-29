import { queryOptions } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { TimetablesDto } from '@/api/schema';
import { groupKeys } from '@/modules/groups/utils/groupQueries';
import type { MemberSchedule } from '@/modules/schedule/types';
import { scheduleConfigOrDefault } from './slotTimes';

/** The weeks of schedule changes asked for, each named by its Monday. */
export interface WeekRange {
  from: string;
  to: string;
}

export const scheduleKeys = {
  all: (groupId: string) => groupKeys.topic(groupId, 'schedule'),
  /** The member's lessons, without those of courses they leave out. */
  own: (groupId: string) => [...scheduleKeys.all(groupId), 'own'] as const,
  /** Every lesson of the group, whoever takes it. */
  whole: (groupId: string) => [...scheduleKeys.all(groupId), 'whole'] as const,
  substitutions: (groupId: string) =>
    [...scheduleKeys.all(groupId), 'substitutions'] as const,
  substitutionsOf: (groupId: string, weeks: WeekRange) =>
    [...scheduleKeys.substitutions(groupId), weeks] as const,
  /** Under the schedule, which reloads when the group's state changes. */
  holidaysOf: (groupId: string, year: number) =>
    [...scheduleKeys.all(groupId), 'holidays', year] as const,
  /** What the group's days off are made of, to change them. */
  daysOff: (groupId: string) =>
    [...scheduleKeys.all(groupId), 'days-off'] as const,
  /** The member's own calendar feed, under its own live update topic. */
  calendarFeed: (groupId: string) => groupKeys.topic(groupId, 'calendarFeed'),
};

const scheduleFrom = ({
  timetables,
  abWeeks,
  ...schedule
}: TimetablesDto): MemberSchedule => ({
  ...schedule,
  timetables: timetables.map(({ scheduleConfig, startsOn, ...timetable }) => ({
    ...timetable,
    startsOn: startsOn ?? null,
    config: scheduleConfigOrDefault(scheduleConfig),
  })),
  abWeeks: abWeeks ?? null,
});

/** Every past, present and coming lesson of the group's, or only the member's own. */
export const scheduleQuery = (groupId: string, isWhole = false) =>
  queryOptions({
    queryKey: isWhole ? scheduleKeys.whole(groupId) : scheduleKeys.own(groupId),
    queryFn: async ({ signal }) =>
      scheduleFrom(
        await unwrap(
          api.GET(
            isWhole
              ? '/groups/{group_id}/admin/schedule/timetables'
              : '/groups/{group_id}/schedule/timetables',
            {
              params: { path: { group_id: groupId } },
              signal,
            },
          ),
        ),
      ),
  });

/** The whole group's schedule without personalization, which every member may read. */
export const wholeScheduleQuery = (groupId: string) =>
  scheduleQuery(groupId, true);

export const substitutionsQuery = (groupId: string, weeks: WeekRange) =>
  queryOptions({
    queryKey: scheduleKeys.substitutionsOf(groupId, weeks),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/schedule/subs', {
          params: { path: { group_id: groupId }, query: weeks },
          signal,
        }),
      ),
  });

/*
 * The server refreshes holidays once a day, and another location or a changed
 * day off reloads them through the schedule's live update, so they stay fresh
 * that long.
 */
const HOLIDAYS_STALE_MS = 24 * 60 * 60 * 1000;

/** The days off touching the year, including runs from or into its neighbours. */
export const holidaysQuery = (groupId: string, year: number) =>
  queryOptions({
    queryKey: scheduleKeys.holidaysOf(groupId, year),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/schedule/holidays', {
          params: { path: { group_id: groupId }, query: { year } },
          signal,
        }),
      ),
    staleTime: HOLIDAYS_STALE_MS,
  });

/** The days off the group added and its region's holidays, from today to the end of next year. */
export const daysOffQuery = (groupId: string) =>
  queryOptions({
    queryKey: scheduleKeys.daysOff(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/admin/schedule/days-off', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });

export const calendarFeedQuery = (groupId: string) =>
  queryOptions({
    queryKey: scheduleKeys.calendarFeed(groupId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/schedule/calendar-feed', {
          params: { path: { group_id: groupId } },
          signal,
        }),
      ),
  });
