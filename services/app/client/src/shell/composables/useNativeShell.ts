import { useUserStore } from '@/modules/account/stores/useUserStore';
import { watch } from 'vue';
import { useRouter } from 'vue-router';
import { clientPlatform, isNativeApp } from '@/api/platform';
import { dismissTopOverlay } from '@/common/composables/useOverlayLayer';
import { useTheme } from '@/common/composables/useTheme';
import { useNativeActions } from '@/shell/composables/useNativeActions';
import { usePushTargets } from '@/shell/composables/usePushTargets';
import { useSpotlightIndex } from '@/shell/composables/useSpotlightIndex';

/**
 * What only the native apps need from the frame around every page: system
 * bars whose icons stay readable on the app's theme, which may differ from
 * the device's, and Android's back button, which closes the overlay on top
 * before it goes back and leaves the app last, taps on notifications, which
 * open what they are about, and what the system asks for from outside the
 * app: quick actions, App Shortcuts and Siri, and Spotlight on iOS.
 */
export function useNativeShell(): void {
  if (!isNativeApp) return;
  const router = useRouter();
  const account = useUserStore();
  const { openPushTarget } = usePushTargets();
  const { runAction, openPath } = useNativeActions();
  void import('@/shell/utils/nativeActions').then(
    ({ appActions, isNativeAction }) => {
      void appActions.addListener('action', ({ kind }) => {
        if (isNativeAction(kind)) void runAction(kind);
      });
      void appActions.addListener('open', ({ path }) => void openPath(path));
    },
  );
  if (clientPlatform === 'ios') useSpotlightIndex();
  const notifications = import('@/api/nativePush');
  void notifications.then(({ listenForPushChanges, listenForPushOpens }) => {
    listenForPushChanges();
    listenForPushOpens((target) => void openPushTarget(target));
  });
  watch(
    () => account.user?.id,
    async (id, previous) => {
      const push = await notifications;
      if (previous) await push.forgetPush();
      if (id && account.user?.id === id) push.registerPush(id);
    },
    { immediate: true },
  );
  const { appliedThemeClass } = useTheme();

  void (async () => {
    const [{ App }, { SystemBars, SystemBarsStyle }] = await Promise.all([
      import('@capacitor/app'),
      import('@capacitor/core'),
    ]);

    watch(
      appliedThemeClass,
      (theme) =>
        void SystemBars.setStyle({
          style:
            theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
        }),
      { immediate: true },
    );

    void App.addListener('backButton', ({ canGoBack }) => {
      if (dismissTopOverlay()) return;
      if (canGoBack) router.back();
      else void App.exitApp();
    });
  })();
}
