import { afterEach, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { queryClient } from '@/api/queryClient';
import { taskKeys } from '@/modules/tasks/utils/taskQueries';
import { useWidgets } from './useWidgets';

const bridge = vi.hoisted(() => ({
  configure:
    vi.fn<(options: { scope: string }) => Promise<{ kinds: string[] }>>(),
  update: vi
    .fn<(options: { timeline: string }) => Promise<void>>()
    .mockResolvedValue(undefined),
}));
const signedIn = ref(true);
const current = ref('class');
const groups = ref([
  { id: 'class', timeZone: 'Europe/Berlin', personalized: true },
]);
vi.mock('@capacitor/core', () => ({ registerPlugin: () => bridge }));
vi.mock('@/i18n', () => ({
  default: {
    global: { locale: ref('en'), t: (key: string) => key, te: () => false },
  },
}));
vi.mock('@/api/client', () => ({ default: {}, unwrap: vi.fn() }));
vi.mock('@/modules/account/stores/useUserStore', () => ({
  useUserStore: () => ({ user: { id: 'member', courses: [] } }),
}));
vi.mock('@/modules/groups/composables/useGroups', () => ({
  useGroups: () => ({ contextGroupId: current, userGroups: groups }),
}));
vi.mock('@/modules/auth/composables/useSession', () => ({
  useSession: () => ({
    isAuthReady: ref(true),
    isApiUnreachable: ref(false),
    isLoggedIn: signedIn,
  }),
}));

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { name: 'group-tasks', path: '/groups/:groupId/tasks', component: {} },
    {
      name: 'group-task',
      path: '/groups/:groupId/tasks/:taskId',
      component: {},
    },
  ],
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  queryClient.clear();
});

it('limits the native cache to installed widgets and stops writes on losing membership', async () => {
  vi.stubGlobal('document', new EventTarget());
  bridge.configure.mockResolvedValue({ kinds: ['tasks'] });
  queryClient.setQueryData(
    taskKeys.list('class', {
      archived: false,
      hideChecked: false,
      personalized: true,
    }),
    {
      items: [
        {
          id: 'one',
          title: 'Equations',
          subjectName: 'Math',
          dueDate: '2099-12-03T00:00:00Z',
          description: 'private details',
        },
      ],
    },
  );
  queryClient.setQueryData(taskKeys.checks(), { itemIds: [] });
  const scope = effectScope();
  try {
    scope.run(() => useWidgets(router));
    await vi.waitFor(() => expect(bridge.update).toHaveBeenCalledTimes(1));
    expect(bridge.update).toHaveBeenLastCalledWith({
      scope: 'member/class',
      kind: 'tasks',
      timeline: expect.stringContaining('/groups/class/tasks/one'),
    });
    expect(bridge.update.mock.lastCall?.[0].timeline).not.toContain(
      'private details',
    );
    expect(queryClient.getQueryCache().getAll()).toHaveLength(2);

    queryClient.setQueryData(taskKeys.checks(), { itemIds: ['one'] });
    await vi.waitFor(() => expect(bridge.update).toHaveBeenCalledTimes(2));
    expect(bridge.update.mock.lastCall?.[0].timeline).not.toContain(
      'Equations',
    );

    groups.value = [];
    await nextTick();
    expect(bridge.configure).toHaveBeenLastCalledWith({ scope: '' });
    queryClient.setQueryData(taskKeys.checks(), { itemIds: [] });
    await nextTick();
    expect(bridge.update).toHaveBeenCalledTimes(2);
  } finally {
    scope.stop();
  }
});
