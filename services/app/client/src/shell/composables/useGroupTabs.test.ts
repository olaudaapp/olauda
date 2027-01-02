import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGroupTabs } from './useGroupTabs';
import { useTabReselect } from './useTabReselect';

const route = vi.hoisted(() => ({
  name: 'group-tasks',
  meta: {},
}));
const push = vi.hoisted(() => vi.fn());
const mounted = vi.hoisted(() => ({
  enter: [] as (() => void)[],
  leave: [] as (() => void)[],
}));
const scrollTo = vi.fn();

vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  onMounted: (hook: () => void) => mounted.enter.push(hook),
  onActivated: () => undefined,
  onDeactivated: (hook: () => void) => mounted.leave.push(hook),
  onBeforeUnmount: () => undefined,
}));
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ push }),
}));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/common/icons', () => ({
  HomeIcon: {},
  TaskIcon: {},
  ScheduleIcon: {},
  NoteIcon: {},
}));
vi.mock('@/modules/groups/composables/useGroupAction', () => ({
  useGroupAction: () => ({
    withGroup: (run: (groupId: string) => void) => run('g1'),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mounted.enter.length = 0;
  mounted.leave.length = 0;
  push.mockResolvedValue(undefined);
  route.name = 'group-tasks';
  route.meta = { navItem: 'group-tasks' };
  vi.stubGlobal('window', {
    scrollTo,
    matchMedia: () => ({ matches: false }),
  });
});

describe('opening a tab', () => {
  it('scrolls the page on screen to its top when its tab is tapped again', async () => {
    await expect(useGroupTabs().openTab('group-tasks')).resolves.toBe(true);

    expect(push).not.toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('goes back to the page of the tab first, where it was left', async () => {
    route.name = 'group-task';

    await useGroupTabs().openTab('group-tasks');

    expect(push).toHaveBeenCalledWith({
      name: 'group-tasks',
      params: { groupId: 'g1' },
    });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('opens another tab at its top', async () => {
    await useGroupTabs().openTab('group-notes');

    expect(push).toHaveBeenCalledOnce();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
  });

  it('leaves the tap to a page with an answer of its own while it is shown', async () => {
    const onReselect = vi.fn();
    useTabReselect('group-tasks', onReselect);
    for (const enter of mounted.enter) enter();

    await useGroupTabs().openTab('group-tasks');
    expect(onReselect).toHaveBeenCalledOnce();
    expect(scrollTo).not.toHaveBeenCalled();

    for (const leave of mounted.leave) leave();
    await useGroupTabs().openTab('group-tasks');
    expect(onReselect).toHaveBeenCalledOnce();
    expect(scrollTo).toHaveBeenCalledOnce();
  });
});
