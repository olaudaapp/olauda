import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createMemoryHistory,
  createRouter,
  type Router,
  type RouterHistory,
} from 'vue-router';
import { useReturnRoute } from './useReturnRoute';

const current = vi.hoisted(() => ({ router: null as Router | null }));

vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRouter: () => current.router,
  useRoute: () => current.router!.currentRoute.value,
}));

/** A memory history that records in each entry what a browser's does. */
function createTrackedHistory(): RouterHistory {
  const history = createMemoryHistory();
  const push = history.push.bind(history);
  const replace = history.replace.bind(history);
  history.push = (to) =>
    push(to, {
      back: history.location,
      position: Number(history.state.position) + 1,
    });
  history.replace = (to) =>
    replace(to, { back: null, position: 0, ...history.state });
  return history;
}

/** Lets a step through the history, which nothing can be awaited for, land. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const FALLBACK = '/home';

describe('useReturnRoute', () => {
  let router: Router;
  const path = () => router.currentRoute.value.fullPath;

  async function start(entry: string) {
    router = createRouter({
      history: createTrackedHistory(),
      routes: [
        { path: '/home', name: 'home', component: {} },
        { path: '/schedule', name: 'schedule', component: {} },
        { path: '/schedule/setup', name: 'setup', component: {} },
        { path: '/settings/:tab?', name: 'settings', component: {} },
      ],
    });
    current.router = router;
    await router.replace(entry);
  }

  /** Opens the page on screen anew, as arriving at it does. */
  const openPage = () => useReturnRoute(FALLBACK);

  async function leave(page: ReturnType<typeof useReturnRoute>) {
    page.leave();
    await settle();
  }

  beforeEach(() => start('/schedule'));

  it('never leads two pages that opened each other back and forth', async () => {
    await router.push('/settings');
    await router.push('/schedule/setup');

    await leave(openPage());
    expect(path()).toBe('/settings');
    await leave(openPage());
    expect(path()).toBe('/schedule');
  });

  it('goes back past the steps taken within the page', async () => {
    await router.push('/settings');
    const settings = openPage();
    await router.push('/settings/schedule');
    await router.push('/settings');

    await leave(settings);
    expect(path()).toBe('/schedule');
  });

  it('goes back once when pressed again before the page is gone', async () => {
    await router.push('/settings');
    await router.push('/schedule/setup');
    const setup = openPage();

    setup.leave();
    await leave(setup);
    expect(path()).toBe('/settings');
  });

  it('opens the fallback for a page opened directly', async () => {
    await start('/settings');
    const settings = openPage();

    expect(settings.canReturn).toBe(false);
    await leave(settings);
    expect(path()).toBe(FALLBACK);
  });

  it('opens the fallback when only the page itself comes before', async () => {
    await start('/settings');
    await router.push('/settings/schedule');

    await leave(openPage());
    expect(path()).toBe(FALLBACK);
  });
});
