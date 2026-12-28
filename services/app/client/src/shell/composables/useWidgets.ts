import { computed, effectScope, ref, watch } from 'vue';
import { useEventListener, useIntervalFn } from '@vueuse/core';
import { useQueries, useQuery } from '@tanstack/vue-query';
import type { Router } from 'vue-router';
import { registerPlugin } from '@capacitor/core';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useSession } from '@/modules/auth/composables/useSession';
import { subjectsQuery } from '@/modules/courses/utils/courseQueries';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { UserGroup } from '@/modules/groups/types';
import { isExamOfMember } from '@/modules/home/utils/exams';
import { personalLessons } from '@/modules/schedule/utils/personalLessons';
import {
  holidaysQuery,
  scheduleQuery,
  substitutionsQuery,
} from '@/modules/schedule/utils/scheduleQueries';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';
import {
  addDays,
  DAYS_PER_WEEK,
  isoDate,
  mondayOf,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import {
  taskChecksQuery,
  taskListQuery,
} from '@/modules/tasks/utils/taskQueries';
import {
  holidayTimeline,
  scheduleTimeline,
  taskTimeline,
  type WidgetContext,
  type WidgetTimeline,
} from '@/shell/utils/widgetTimelines';

type Kind = 'holidays' | 'schedule' | 'tasks';

interface WidgetTarget {
  kind: Kind;
  groupId: string;
}

const widgets = registerPlugin<{
  /**
   * Whose widgets these are and the groups they may show. Returns the timelines
   * the installed ones need. Without an account, everything saved is deleted.
   */
  configure(options: {
    account: string;
    /** The group a widget shows until the user chooses one for it. */
    currentGroupId: string | null;
    groups: { id: string; name: string }[];
  }): Promise<{ widgets: WidgetTarget[] }>;
  update(
    options: WidgetTarget & { account: string; timeline: string },
  ): Promise<void>;
}>('Widgets');

/** Only installed widgets observe queries. Reuse the app's cache and live updates. */
export function useWidgets(router: Router) {
  const user = useUserStore();
  const { isAuthReady, isApiUnreachable, isLoggedIn } = useSession();
  const { contextGroupId, userGroups } = useGroups();
  const groups = computed(() =>
    userGroups.value.filter(
      (group) => !group.banned && group.courseSetup !== 'pending',
    ),
  );
  const account = computed(() => {
    if (!isAuthReady.value || isApiUnreachable.value) return undefined;
    return isLoggedIn.value ? user.user?.id : '';
  });
  const targets = ref<WidgetTarget[]>([]);
  const now = ref(new Date());
  useIntervalFn(() => {
    if (targets.value.length) now.value = new Date();
  }, 60_000);
  const resume = ref(0);
  useEventListener(document, 'visibilitychange', () => {
    if (!document.hidden) {
      now.value = new Date();
      resume.value++;
    }
  });
  const currentGroupId = computed(
    () =>
      groups.value.find((group) => group.id === contextGroupId.value)?.id ??
      null,
  );
  watch(
    [account, groups, currentGroupId, resume],
    async ([owner, shown, current], _, onCleanup) => {
      if (owner === undefined) return;
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      const result = await widgets
        .configure({
          account: owner,
          currentGroupId: owner ? current : null,
          groups: owner ? shown.map(({ id, name }) => ({ id, name })) : [],
        })
        .catch(() => null);
      if (
        !cancelled &&
        result &&
        JSON.stringify(targets.value) !== JSON.stringify(result.widgets)
      )
        targets.value = result.widgets;
    },
    { immediate: true },
  );

  /** The groups' own days, as one text so a new minute alone changes nothing. */
  const days = computed(() =>
    groups.value.map((group) => schoolDayOf(now.value, group.timeZone)).join(),
  );
  watch(
    // Android keeps only the current group, so going back to one saves it again.
    [account, targets, groups, days, i18n.global.locale, currentGroupId],
    ([owner, wanted, shown, , locale], _, onCleanup) => {
      if (!owner || !wanted.length) return;
      const observers = effectScope();
      onCleanup(() => observers.stop());
      for (const group of shown) {
        const kinds = wanted
          .filter(({ groupId }) => groupId === group.id)
          .map(({ kind }) => kind);
        if (!kinds.length) continue;
        const context: WidgetContext = {
          groupId: group.id,
          timeZone: group.timeZone,
          today: schoolDayOf(now.value, group.timeZone),
          schoolDays: group.schoolDays,
          locale,
          clockLocale: navigator.language,
          path: (route) => router.resolve(route).fullPath,
          t: (key, values = {}, plural = 1) =>
            i18n.global.t(key, values, plural),
          te: (key) => i18n.global.te(key),
        };
        const publish = (
          kind: Kind,
          build: () => WidgetTimeline | undefined,
        ) => {
          watch(
            () => JSON.stringify(build()),
            (timeline) => {
              if (!timeline || account.value !== owner) return;
              void widgets
                .update({ account: owner, groupId: group.id, kind, timeline })
                .catch(() => undefined);
            },
            { immediate: true },
          );
        };
        observers.run(() => observeGroup(context, group, kinds, publish));
      }
    },
    { immediate: true },
  );
}

type Publish = (kind: Kind, build: () => WidgetTimeline | undefined) => void;

function observeGroup(
  context: WidgetContext,
  group: UserGroup,
  kinds: readonly Kind[],
  publish: Publish,
) {
  const showsTasks = kinds.includes('tasks');
  const showsSchedule = kinds.includes('schedule');
  const tasks =
    showsTasks || showsSchedule ? useOpenGroupTasks(group) : undefined;
  if (tasks && showsTasks) {
    publish(
      'tasks',
      () => tasks.open.value && taskTimeline(context, tasks.open.value),
    );
  }
  if (showsSchedule || kinds.includes('holidays')) {
    observeSchedule(context, group, kinds, publish, tasks);
  }
}

/** The group's tasks the member has not checked off. */
function useOpenGroupTasks(group: UserGroup) {
  const list = useQuery(
    taskListQuery(group.id, {
      archived: false,
      hideChecked: false,
      personalized: group.personalized,
    }),
    queryClient,
  );
  const checks = useQuery(taskChecksQuery(), queryClient);
  const open = computed(() => {
    if (!list.data.value || !checks.data.value) return undefined;
    const checked = new Set(checks.data.value.itemIds);
    return list.data.value.items.filter((task) => !checked.has(task.id));
  });
  const isLoading = computed(
    () => list.isLoading.value || checks.isLoading.value,
  );
  return { open, isLoading };
}

function observeSchedule(
  context: WidgetContext,
  group: UserGroup,
  kinds: readonly Kind[],
  publish: Publish,
  tasks: ReturnType<typeof useOpenGroupTasks> | undefined,
) {
  const { id } = group;
  const account = useUserStore();
  const today = parseIsoDate(context.today);
  const monday = mondayOf(today);
  const next = addDays(monday, DAYS_PER_WEEK);
  const year = today.getFullYear();
  // The next holidays, or school after them, may lie in the next year.
  const years = [year, year + 1];
  const holidays = useQueries(
    {
      queries: years.map((year) => holidaysQuery(id, year)),
    },
    queryClient,
  );
  const known = computed(() =>
    holidays.value.flatMap((result) => result.data ?? []),
  );
  if (kinds.includes('holidays')) {
    publish('holidays', () =>
      holidays.value.some((result) => !result.data)
        ? undefined
        : holidayTimeline(context, known.value, !!group.holidayRegion),
    );
  }
  if (!kinds.includes('schedule')) return;
  const schedule = useQuery(scheduleQuery(id), queryClient);
  const subjects = useQuery(subjectsQuery(id), queryClient);
  const mondays = [isoDate(monday), isoDate(next)];
  const changes = useQueries(
    {
      queries: mondays.map((from) =>
        substitutionsQuery(id, { from, to: from }),
      ),
    },
    queryClient,
  );
  publish('schedule', () => {
    if (
      !schedule.data.value ||
      !subjects.data.value ||
      holidays.value.some((result) => !result.data) ||
      changes.value.some((result) => !result.data) ||
      // Lessons show without the tasks if those can't be loaded.
      tasks?.isLoading.value
    )
      return;
    const hasCourseSelection = group.courseSetup === 'done';
    const { lessons } = personalLessons(
      schedule.data.value.lessons,
      subjects.data.value,
      {
        courseIds: new Set(
          account.user?.courses.map((course) => course.courseId),
        ),
        hasCourseSelection,
        isPersonalized: group.personalized && hasCourseSelection,
        schedulesCoursesIndividually: group.groupType === 'abitur',
      },
    );
    const weeks = mondays.map((monday, index) => ({
      monday,
      changes: changes.value[index]?.data ?? [],
    }));
    return scheduleTimeline(
      context,
      { lessons, abWeeks: schedule.data.value.abWeeks ?? null },
      scheduleConfigOrDefault(group.scheduleConfig),
      weeks,
      known.value,
      tasks?.open.value?.filter(isExamOfMember),
    );
  });
}
