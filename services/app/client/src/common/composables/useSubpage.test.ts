import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { reactive } from 'vue';
import { useSubpage } from './useSubpage';

const current = vi.hoisted(() => ({ router: null as Router | null }));

vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRouter: () => current.router,
  useRoute: () =>
    reactive({
      get query() {
        return current.router!.currentRoute.value.query;
      },
    }),
}));

/** Going back resolves with the navigation, not with the call. */
const settled = (router: Router) =>
  new Promise<void>((resolve) => {
    const stop = router.afterEach(() => {
      stop();
      resolve();
    });
  });

describe('useSubpage', () => {
  let router: Router;

  beforeEach(async () => {
    router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/setup', component: {} }],
    });
    current.router = router;
    await router.push('/setup?created=true');
  });

  it('opens a subpage as a step in the history and goes back to the page', async () => {
    const { subpage, open, close } = useSubpage<'times'>('step');
    expect(subpage.value).toBeNull();

    await open('times');
    expect(subpage.value).toBe('times');
    expect(router.currentRoute.value.fullPath).toBe(
      '/setup?created=true&step=times',
    );

    const wentBack = settled(router);
    close();
    await wentBack;
    expect(subpage.value).toBeNull();
    expect(router.currentRoute.value.fullPath).toBe('/setup?created=true');
  });

  it('opens the page itself for an address that names a subpage', async () => {
    await router.push('/setup?created=true&step=times');
    const cleaned = settled(router);
    const { subpage } = useSubpage<'times'>('step');

    expect(subpage.value).toBeNull();
    await cleaned;
    expect(router.currentRoute.value.fullPath).toBe('/setup?created=true');
  });
});
