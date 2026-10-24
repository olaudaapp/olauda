import { watch } from 'vue';
import { useRouter } from 'vue-router';
import type { PushTarget } from '@/api/schema';
import { isNativeApp } from '@/api/platform';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { useSession } from '@/modules/auth/composables/useSession';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  readTarget,
  targetRoute,
} from '@/modules/notifications/utils/notificationTargets';

/**
 * The registration lasts while the app is used; renewing it when the app
 * comes back after this long keeps the device known for as long as its
 * session lasts.
 */
const RENEW_AFTER_MS = 6 * 60 * 60 * 1000;

/**
 * The native apps' push notifications. While someone is signed in, the
 * device receives their notifications; the system is asked for permission
 * when they sign in, unless they turned every kind off. Once nobody is, the
 * device forgets its key. A tapped notification opens what it is about.
 */
export function usePushNotifications(): void {
  if (!isNativeApp) return;
  const router = useRouter();
  const { isAuthReady, isLoggedIn } = useSession();
  const userStore = useUserStore();
  const { settings } = usePageSettings('notifications');
  const announcementList = useAnnouncementListModal();
  const { activeGroupId } = useGroups();

  async function open(target: PushTarget): Promise<void> {
    await router.push(targetRoute(target));
    if (
      target.kind === 'announcement' &&
      activeGroupId.value === target.groupId
    ) {
      announcementList.show();
    }
  }

  void (async () => {
    const [{ App }, device] = await Promise.all([
      import('@capacitor/app'),
      import('@/modules/notifications/utils/pushDevice'),
    ]);
    let registeredAt = 0;

    async function sync({ prompt }: { prompt: boolean }): Promise<void> {
      try {
        const permission = await device.syncDevice({ prompt });
        if (permission === 'granted') registeredAt = Date.now();
      } catch {
        // Tried again when the app comes back.
      }
    }

    // Asked as the app starts signed in or someone signs in, once the
    // profile says whether they want any notifications; never as the app
    // merely comes back, which would ask again and again.
    watch(
      () => userStore.user?.id,
      (userId) => {
        if (!userId) return;
        const { announcements, scheduleChanges } = settings.value;
        void sync({ prompt: announcements || scheduleChanges });
      },
      { immediate: true },
    );

    watch(
      [isAuthReady, isLoggedIn],
      ([ready, signedIn]) => {
        if (!ready || signedIn) return;
        registeredAt = 0;
        void device.forgetDevice();
      },
      { immediate: true },
    );

    void App.addListener('resume', () => {
      if (userStore.user && Date.now() - registeredAt > RENEW_AFTER_MS) {
        void sync({ prompt: false });
      }
    });

    device.onNotificationOpened((value) => {
      const target = readTarget(value);
      if (target) void open(target);
    });
  })();
}
