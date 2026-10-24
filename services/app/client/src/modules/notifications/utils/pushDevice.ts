import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import api, { unwrap } from '@/api/client';
import { nativeBuild } from '@/api/nativeSession';
import type { PushService } from '@/api/schema';

/**
 * The native apps' registration for push notifications. Each device keeps a
 * key of its own that the API encrypts every notification to, so Apple and
 * Google, which deliver them, cannot read them: the app's native code makes
 * the key and decrypts with it, and hands this code its public half only.
 * Loaded only in the native apps.
 */

/** Whether the system lets the app show notifications, as the user decided. */
export type NotificationPermission = 'granted' | 'denied' | 'prompt';

interface PushRegistration {
  service: PushService;
  /** The address Apple or Google gave the app on this device. */
  token: string;
  /** The public half of the device's notification key, in base64url. */
  publicKey: string;
  /** The secret the device shares with the API for it (RFC 8291). */
  authSecret: string;
}

interface PushNotificationsPlugin {
  checkPermission(): Promise<{ permission: NotificationPermission }>;
  requestPermission(): Promise<{ permission: NotificationPermission }>;
  /**
   * Registers with Apple's or Google's push service and resolves with where
   * this device receives notifications and the public half of its key, which
   * it makes on first use.
   */
  register(): Promise<PushRegistration>;
  /**
   * Forgets the key and the registration, so nothing sent to this device can
   * be read anymore, and removes the notifications it shows.
   */
  unregister(): Promise<void>;
  openSettings(): Promise<void>;
  addListener(
    eventName: 'notificationOpened',
    listener: (event: { target: unknown }) => void,
  ): Promise<PluginListenerHandle>;
}

// Native code of the app itself (ios/App/App/PushNotificationsPlugin.swift,
// android/app/src/main/java/com/olauda/app/PushNotificationsPlugin.java).
const PushNotifications =
  registerPlugin<PushNotificationsPlugin>('PushNotifications');

export async function notificationPermission(): Promise<NotificationPermission> {
  return (await PushNotifications.checkPermission()).permission;
}

/**
 * Lets this device receive the account's notifications, or renews its
 * registration. The API ties it to this session.
 */
export async function registerDevice(): Promise<void> {
  const registration = await PushNotifications.register();
  await unwrap(
    api.PUT('/push/device', {
      body: { ...registration, app: await nativeBuild() },
    }),
  );
}

/**
 * Registers the device once the system lets the app notify, asking the user
 * first only when `prompt` says so: the system asks only once.
 */
export async function syncDevice({
  prompt,
}: {
  prompt: boolean;
}): Promise<NotificationPermission> {
  let permission = await notificationPermission();
  if (permission === 'prompt' && prompt) {
    permission = (await PushNotifications.requestPermission()).permission;
  }
  if (permission === 'granted') await registerDevice();
  return permission;
}

/**
 * Stops the notifications before signing out: the API forgets the device
 * while the session still lets it ask, and the device its key.
 */
export async function unregisterDevice(): Promise<void> {
  await unwrap(api.DELETE('/push/device')).catch(() => undefined);
  await forgetDevice();
}

/**
 * Forgets the device's key, as after its session ended elsewhere. The API
 * forgets the device with the session.
 */
export function forgetDevice(): Promise<void> {
  return PushNotifications.unregister().catch(() => undefined);
}

export function openNotificationSettings(): Promise<void> {
  return PushNotifications.openSettings();
}

/** Calls `listener` with what each tapped notification names. */
export function onNotificationOpened(
  listener: (target: unknown) => void,
): void {
  void PushNotifications.addListener('notificationOpened', ({ target }) =>
    listener(target),
  );
}
