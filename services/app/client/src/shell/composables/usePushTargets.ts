import { useRouter } from 'vue-router';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { useAnnouncementStore } from '@/modules/announcements/stores/useAnnouncementStore';
import { parsePushTarget, pushTargetRoute } from '@/shell/utils/pushTargets';

/**
 * Opens what a tapped notification is about: the group's schedule, or the
 * list of its announcements, where the announcement counts as read just as
 * when the card opens the list.
 */
export function usePushTargets() {
  const router = useRouter();
  const announcementList = useAnnouncementListModal();
  const announcements = useAnnouncementStore();

  async function openPushTarget(
    data: Partial<Record<string, string>>,
  ): Promise<void> {
    const target = parsePushTarget(data);
    if (!target) return;
    // A tap that launched the app waits for the page the app starts on.
    await router.isReady();
    const route = pushTargetRoute(target, router.currentRoute.value);
    if (route) await router.push(route).catch(() => undefined);
    // Signing in first, or a group left since, leads elsewhere.
    if (
      target.view !== 'announcement' ||
      router.currentRoute.value.params.groupId !== target.group
    ) {
      return;
    }
    announcementList.show();
    void announcements.markRead([target.announcement]);
  }

  return { openPushTarget };
}
