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

const widgets = registerPlugin<{
  configure(options: { scope: string }): Promise<{ kinds: Kind[] }>;
  update(options: {
    scope: string;
    kind: Kind;
    timeline: string;
  }): Promise<void>;
}>('Widgets');

/** Only installed widgets observe queries. Reuse the app's cache and live updates. */
export function useWidgets(router: Router) {
  const account = useUserStore();
  const { isAuthReady, isApiUnreachable, isLoggedIn } = useSession();
  const { contextGroupId, userGroups } = useGroups();
  const group = computed(() =>
    userGroups.value.find(
      (g) =>
        g.id === contextGroupId.value &&
        !g.banned &&
        g.courseSetup !== 'pending',
    ),
  );
  const scope = computed(() => {
    if (!isAuthReady.value || isApiUnreachable.value) return undefined;
    if (!isLoggedIn.value || !group.value) return '';
    return account.user ? account.user.id + '/' + group.value.id : undefined;
  });
  const kinds = ref<Kind[]>([]);
  const now = ref(new Date());
  useIntervalFn(() => {
    if (kinds.value.length) now.value = new Date();
  }, 60_000);
  const resume = ref(0);
  useEventListener(document, 'visibilitychange', () => {
    if (!document.hidden) {
      now.value = new Date();
      resume.value++;
    }
  });
  watch(
    [scope, resume],
    async ([owner], _, onCleanup) => {
      if (owner === undefined) return;
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      const result = await widgets
        .configure({ scope: owner })
        .catch(() => null);
      if (!cancelled && result && kinds.value.join() !== result.kinds.join())
        kinds.value = result.kinds;
    },
    { immediate: true },
  );

  const today = computed(
    () => group.value && schoolDayOf(now.value, group.value.timeZone),
  );
  watch(
    [scope, kinds, group, today, i18n.global.locale],
    ([owner, installed, current, date, locale], _, onCleanup) => {
      if (!owner || !installed.length || !current || !date) return;
      const observers = effectScope();
      onCleanup(() => observers.stop());
      const context: WidgetContext = {
        groupId: current.id,
        timeZone: current.timeZone,
        today: date,
        schoolDays: current.schoolDays,
        locale,
        clockLocale: navigator.language,
        path: (route) => router.resolve(route).fullPath,
        t: i18n.global.t.bind(i18n.global),
        te: i18n.global.te.bind(i18n.global),
      };
      const publish = (kind: Kind, build: () => WidgetTimeline | undefined) => {
        watch(
          () => JSON.stringify(build()),
          (timeline) => {
            if (timeline && scope.value === owner) {
              void widgets
                .update({ scope: owner, kind, timeline })
                .catch(() => undefined);
            }
          },
          { immediate: true },
        );
      };
      observers.run(() => {
        if (installed.includes('tasks')) {
          const list = useQuery(
            taskListQuery(current.id, {
              archived: false,
              hideChecked: false,
              personalized: current.personalized,
            }),
            queryClient,
          );
          const checks = useQuery(taskChecksQuery(), queryClient);
          publish('tasks', () => {
            if (!list.data.value || !checks.data.value) return;
            return taskTimeline(
              context,
              list.data.value.items,
              new Set(checks.data.value.itemIds),
            );
          });
        }
        if (installed.includes('holidays') || installed.includes('schedule')) {
          observeSchedule(context, current, installed, publish);
        }
      });
    },
    { immediate: true },
  );
}

function observeSchedule(
  context: WidgetContext,
  group: UserGroup,
  installed: Kind[],
  publish: (kind: Kind, build: () => WidgetTimeline | undefined) => void,
) {
  const { id } = group;
  const account = useUserStore();
  const today = parseIsoDate(context.today);
  const monday = mondayOf(today);
  const next = addDays(monday, DAYS_PER_WEEK);
  const year = today.getFullYear();
  const years = [year];
  const crossesNewYear =
    addDays(next, DAYS_PER_WEEK - 1).getFullYear() !== year;
  if (installed.includes('holidays') || crossesNewYear) years.push(year + 1);
  const holidays = useQueries(
    {
      queries: years.map((year) => holidaysQuery(id, year)),
    },
    queryClient,
  );
  const known = computed(() =>
    holidays.value.flatMap((result) => result.data ?? []),
  );
  if (installed.includes('holidays')) {
    publish('holidays', () =>
      holidays.value.some((result) => !result.data)
        ? undefined
        : holidayTimeline(context, known.value, !!group.holidayRegion),
    );
  }
  if (!installed.includes('schedule')) return;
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
      holidays.value.some(
        (result, index) => !result.data && (index === 0 || crossesNewYear),
      ) ||
      changes.value.some((result) => !result.data)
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
      lessons,
      scheduleConfigOrDefault(group.scheduleConfig),
      weeks,
      known.value,
    );
  });
}
