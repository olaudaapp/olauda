import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import api, { unwrap } from './client';
import { clientPlatform } from './platform';
import type { PushRegistration } from './schema';

interface PushPlugin {
  token(): Promise<{ token: string | null }>;
  install(options: { key: string }): Promise<void>;
  clear(): Promise<void>;
  addListener(
    event: 'tokenChanged',
    listener: () => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: 'opened',
    listener: (target: Record<string, string>) => void,
  ): Promise<PluginListenerHandle>;
}

const push = registerPlugin<PushPlugin>('EncryptedPush');
const storageKey = 'session.push';
let owner: string | null = null;
let pending = Promise.resolve();

async function sync(userId: string): Promise<void> {
  const { token } = await push.token();
  if (owner !== userId) return;
  if (!token) {
    await push.clear();
    await unwrap(api.DELETE('/user/push'));
    return;
  }

  const stored = (await SecureStorage.get(storageKey)) as {
    userId: string;
    key: string;
  } | null;
  const key =
    stored?.userId === userId
      ? stored.key
      : btoa(
          String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))),
        );
  const { id } = await App.getInfo();
  if (owner !== userId) return;
  await SecureStorage.set(storageKey, { userId, key });
  await push.install({ key });
  if (owner !== userId) {
    await push.clear();
    return;
  }
  const platform: PushRegistration['platform'] =
    clientPlatform === 'android'
      ? 'android'
      : id === 'com.olauda.app.debug'
        ? 'iosDebug'
        : 'ios';
  // This build's native part shows a later day's wording (`bodyToday`).
  await unwrap(
    api.PUT('/user/push', { body: { token, platform, key, rewords: true } }),
  );
}

function refresh(): void {
  // A permission sheet may itself resume the app. Serialize registration
  // with token changes and retry transient failures on the next resume.
  pending = pending
    .then(async () => {
      if (owner) await sync(owner);
    })
    .catch(() => undefined);
}

export function listenForPushChanges(): void {
  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) refresh();
  });
  void push.addListener('tokenChanged', refresh);
}

/**
 * Taps on notifications, with where each leads as the native app decrypted
 * it. A tap that launched the app arrives as soon as this listens.
 */
export function listenForPushOpens(
  open: (target: Record<string, string>) => void,
): void {
  void push.addListener('opened', open);
}

export function registerPush(userId: string): void {
  owner = userId;
  refresh();
}

export async function forgetPush(): Promise<void> {
  owner = null;
  await Promise.allSettled([push.clear(), SecureStorage.remove(storageKey)]);
}
