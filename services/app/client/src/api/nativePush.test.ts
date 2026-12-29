import { afterEach, expect, it, vi } from 'vitest';
import type { PushRegistration } from './schema';
import { forgetPush, registerPush } from './nativePush';

const mocks = vi.hoisted(() => ({
  token: vi.fn<() => Promise<{ token: string | null }>>(),
  install: vi.fn(),
  clear: vi.fn(),
  put: vi.fn<(path: string, request: { body: PushRegistration }) => void>(),
  remove: vi.fn(),
  read: vi.fn(),
  store: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({ registerPlugin: () => mocks }));
vi.mock('@capacitor/app', () => ({
  App: { getInfo: () => ({ id: 'com.olauda.app.debug' }) },
}));
vi.mock('@aparajita/capacitor-secure-storage', () => ({
  SecureStorage: { get: mocks.read, set: mocks.store, remove: vi.fn() },
}));
vi.mock('./client', () => ({
  default: { PUT: mocks.put, DELETE: mocks.remove },
  unwrap: (result: unknown) => result,
}));
vi.mock('./platform', () => ({ clientPlatform: 'ios' }));

afterEach(async () => {
  await forgetPush();
  vi.resetAllMocks();
});

it('keeps the key on token rotation but replaces it for another account', async () => {
  const key = btoa('a'.repeat(32));
  mocks.read.mockResolvedValue({ userId: 'first', key });
  mocks.token.mockResolvedValue({ token: 'updated' });
  registerPush('first');
  await vi.waitFor(() =>
    expect(mocks.put).toHaveBeenCalledWith('/user/push', {
      body: { token: 'updated', platform: 'iosDebug', key, rewords: true },
    }),
  );
  await forgetPush();
  registerPush('second');
  await vi.waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(2));
  const next = mocks.put.mock.lastCall?.[1].body.key ?? '';
  expect(atob(next)).toHaveLength(32);
  expect(next).not.toBe(key);
  expect(mocks.install).toHaveBeenLastCalledWith({ key: next });
});

it('removes the registration after permission is withdrawn', async () => {
  mocks.token.mockResolvedValue({ token: null });
  registerPush('first');
  await vi.waitFor(() =>
    expect(mocks.remove).toHaveBeenCalledWith('/user/push'),
  );
  expect(mocks.clear).toHaveBeenCalled();
  expect(mocks.put).not.toHaveBeenCalled();
});

it('ignores a permission prompt that finishes after sign-out', async () => {
  const prompt = Promise.withResolvers<{ token: string }>();
  mocks.token.mockReturnValue(prompt.promise);
  registerPush('first');
  await vi.waitFor(() => expect(mocks.token).toHaveBeenCalled());
  await forgetPush();
  prompt.resolve({ token: 'late' });
  await prompt.promise;
  expect(mocks.install).not.toHaveBeenCalled();
  expect(mocks.put).not.toHaveBeenCalled();
});
