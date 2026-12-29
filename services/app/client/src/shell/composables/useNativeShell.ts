import { useUserStore } from '@/modules/account/stores/useUserStore';
import { computed, effectScope, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { clientPlatform, isNativeApp } from '@/api/platform';
import {
  dismissTopOverlay,
  isOverlayOpen,
} from '@/common/composables/useOverlayLayer';
import { useTheme } from '@/common/composables/useTheme';
import { useNativeActions } from '@/shell/composables/useNativeActions';
import { usePushTargets } from '@/shell/composables/usePushTargets';
import { useSpotlightIndex } from '@/shell/composables/useSpotlightIndex';

/**
 * What only the native apps need from the frame around every page: system
 * bars whose icons stay readable on the app's theme, which may differ from
 * the device's, and Android's back button, which closes the overlay on top
 * before it goes back. Where back would leave the app, the app lets Android
 * have it, which previews the home screen during the gesture (predictive
 * back). Taps on notifications, which
 * open what they are about, and what the system asks for from outside the
 * app: widgets, quick actions, App Shortcuts and Siri, and Spotlight on iOS.
 */
export function useNativeShell(): void {
  if (!isNativeApp) return;
  const route = useRoute();
  const router = useRouter();
  const account = useUserStore();
  const nativeScope = effectScope();
  void import('./useWidgets').then(({ useWidgets }) => {
    if (nativeScope.active) nativeScope.run(() => useWidgets());
  });
  const { openPushTarget } = usePushTargets();
  const { runAction, openPath, receiveFiles } = useNativeActions();
  void import('@/shell/utils/nativeActions').then(
    ({ appActions, isNativeAction, readNativeFiles }) => {
      void appActions.addListener('action', ({ kind, groupId }) => {
        if (isNativeAction(kind)) void runAction(kind, groupId);
      });
      void appActions.addListener(
        'share',
        ({ files }) => void receiveFiles(() => readNativeFiles(files)),
      );
      void appActions.addListener('open', ({ path }) => void openPath(path));
    },
  );
  if (clientPlatform === 'ios') {
    document.documentElement.dataset.nativeTabs = '';
    useSpotlightIndex();
    void import('./useNativeTheme').then(({ useNativeTheme }) => {
      if (nativeScope.active) nativeScope.run(() => useNativeTheme());
    });
    void import('@/shell/utils/nativeScreenShape').then(
      ({ followScreenShape }) => followScreenShape(),
    );
  }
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

    if (clientPlatform === 'android') {
      // The history is not reactive; it has moved by the time the route has.
      const hasPageBehind = ref(false);
      watch(
        () => route.fullPath,
        () => {
          hasPageBehind.value = !!router.options.history.state.back;
        },
        { immediate: true },
      );
      const handlesBack = computed(
        () => isOverlayOpen.value || hasPageBehind.value,
      );
      watch(
        handlesBack,
        (enabled) => void App.toggleBackButtonHandler({ enabled }),
        { immediate: true },
      );
    }
  })();
}
