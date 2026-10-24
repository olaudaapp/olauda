import { onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginListenerHandle } from '@capacitor/core';
import { isNativeApp } from '@/api/platform';
import { useToast } from '@/common/composables/useToast';
import type { NotificationPermission } from '@/modules/notifications/utils/pushDevice';

/**
 * Whether this device may show notifications, for a page that offers to
 * change it; `null` in the web app, which gets none. Checked again whenever
 * the app comes back, as from the system's settings.
 */
export function useNotificationPermission() {
  const permission = ref<NotificationPermission | null>(null);
  const toast = useToast();
  const { t } = useI18n();
  let resumed: PluginListenerHandle | null = null;
  let unmounted = false;

  const device = () => import('@/modules/notifications/utils/pushDevice');

  async function refresh(): Promise<void> {
    const pushDevice = await device();
    const previous = permission.value;
    permission.value = await pushDevice.notificationPermission();
    // Turned on in the system's settings: the device registers right away.
    if (previous && previous !== 'granted' && permission.value === 'granted') {
      await pushDevice.registerDevice().catch(() => undefined);
    }
  }

  async function turnOn(): Promise<void> {
    try {
      permission.value = await (await device()).syncDevice({ prompt: true });
    } catch {
      toast.error(t('account.errors.turn_on_notifications'));
    }
  }

  function openSettings(): void {
    void device().then((pushDevice) => pushDevice.openNotificationSettings());
  }

  onMounted(async () => {
    if (!isNativeApp) return;
    void refresh();
    const { App } = await import('@capacitor/app');
    const handle = await App.addListener('resume', () => void refresh());
    if (unmounted) void handle.remove();
    else resumed = handle;
  });

  onUnmounted(() => {
    unmounted = true;
    void resumed?.remove();
  });

  return { permission, turnOn, openSettings };
}
