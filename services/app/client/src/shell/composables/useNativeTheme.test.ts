import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';

const setMode = vi.hoisted(() => vi.fn<(options: { mode: string }) => void>());
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ setMode }) }));

let scope: ReturnType<typeof effectScope>;
let deviceIsDark: boolean;
let changeDevice: (dark: boolean) => void;

beforeEach(() => {
  vi.resetModules();
  deviceIsDark = false;
  const query = new EventTarget();
  Object.defineProperty(query, 'matches', { get: () => deviceIsDark });
  changeDevice = (dark) => {
    deviceIsDark = dark;
    query.dispatchEvent(Object.assign(new Event('change'), { matches: dark }));
  };
  vi.stubGlobal('window', { matchMedia: () => query });
  vi.stubGlobal('document', {
    documentElement: { classList: { toggle: vi.fn() } },
    querySelectorAll: () => [],
  });
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function start() {
  const { useTheme } = await import('@/common/composables/useTheme');
  const { useNativeTheme } = await import('./useNativeTheme');
  scope.run(useNativeTheme);
  return useTheme();
}

it('passes on the chosen theme at the start and on every change', async () => {
  const { applyTheme } = await start();
  expect(setMode.mock.calls).toEqual([[{ mode: 'system' }]]);
  for (const mode of ['dark', 'light', 'system'] as const) {
    applyTheme(mode);
    await nextTick();
    expect(setMode).toHaveBeenLastCalledWith({ mode });
  }
});

it('forces no appearance while the app follows the device', async () => {
  const { appliedThemeClass, applyTheme } = await start();
  applyTheme('system');
  changeDevice(true);
  await nextTick();
  expect(appliedThemeClass.value).toBe('dark');
  expect(setMode.mock.calls).toEqual([[{ mode: 'system' }]]);
});
