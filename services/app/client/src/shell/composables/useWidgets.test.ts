import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useWidgets } from './useWidgets';

const bridge = vi.hoisted(() => ({
  configure:
    vi.fn<
      (options: {
        account: string;
      }) => Promise<{ installed: boolean; token: string | null }>
    >(),
  connect: vi.fn<(options: { token: string }) => Promise<void>>(),
}));
const register = vi.hoisted(() =>
  vi.fn<
    (path: string, options: { body: { token: string } }) => Promise<unknown>
  >(),
);
const signedIn = ref(true);
const current = ref('class');
const groups = ref<{ id: string; name: string; banned?: boolean }[]>([]);

vi.mock('@capacitor/core', () => ({ registerPlugin: () => bridge }));
vi.mock('@/i18n', () => ({ default: { global: { locale: ref('en') } } }));
vi.mock('@/api/client', () => ({
  default: { PUT: register },
  API_BASE_URL: 'https://api.test',
  unwrap: (request: Promise<unknown>) => request,
}));
vi.mock('@/modules/account/stores/useUserStore', () => ({
  useUserStore: () => ({ user: { id: 'member' } }),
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

let scope: ReturnType<typeof effectScope>;

beforeEach(() => {
  vi.stubGlobal('document', new EventTarget());
  signedIn.value = true;
  groups.value = [
    { id: 'class', name: '10b' },
    { id: 'club', name: 'Chess' },
    { id: 'gone', name: 'Gone', banned: true },
  ];
  register.mockResolvedValue(undefined);
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const start = (state: { installed: boolean; token: string | null }) => {
  bridge.configure.mockResolvedValue(state);
  scope.run(useWidgets);
};

it('hands installed widgets a token once the API knows it', async () => {
  let registered = () => {};
  register.mockReturnValue(
    new Promise<void>((resolve) => {
      registered = resolve;
    }),
  );
  start({ installed: true, token: null });
  await vi.waitFor(() => expect(register).toHaveBeenCalledOnce());
  expect(bridge.configure).toHaveBeenLastCalledWith({
    account: 'member',
    currentGroupId: 'class',
    groups: [
      { id: 'class', name: '10b' },
      { id: 'club', name: 'Chess' },
    ],
  });
  const { token } = register.mock.lastCall![1].body;
  expect(token).toMatch(/^[\w-]{43}$/);
  await nextTick();
  expect(bridge.connect).not.toHaveBeenCalled();

  registered();
  await vi.waitFor(() =>
    expect(bridge.connect).toHaveBeenCalledWith({
      account: 'member',
      token,
      url: 'https://api.test/widgets',
      language: 'en',
    }),
  );
});

it('renews the token the widgets have on every visit', async () => {
  start({ installed: true, token: 'saved' });
  await vi.waitFor(() => expect(bridge.connect).toHaveBeenCalledOnce());
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(2));
  expect(register.mock.lastCall![1].body.token).toBe('saved');
});

it('asks for no token without a widget', async () => {
  start({ installed: false, token: null });
  await vi.waitFor(() => expect(bridge.configure).toHaveBeenCalledOnce());
  await nextTick();
  expect(register).not.toHaveBeenCalled();
});

it('has everything deleted on signing out', async () => {
  start({ installed: true, token: 'saved' });
  await vi.waitFor(() => expect(bridge.connect).toHaveBeenCalledOnce());
  signedIn.value = false;
  await vi.waitFor(() =>
    expect(bridge.configure).toHaveBeenLastCalledWith({
      account: '',
      currentGroupId: null,
      groups: [],
    }),
  );
  await nextTick();
  expect(register).toHaveBeenCalledOnce();
});
