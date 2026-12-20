import { ref } from 'vue';
import { useRouter, type RouteRecordName } from 'vue-router';
import { useGroupAction } from '@/modules/groups/composables/useGroupAction';
import { useGroupFileUpload } from '@/modules/groups/composables/useGroupFileUpload';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useSession } from '@/modules/auth/composables/useSession';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { appLinkLocation } from '@/shell/utils/appLinks';
import type { NativeAction } from '@/shell/utils/nativeActions';

const OPENED_PAGES: Partial<Record<NativeAction, RouteRecordName>> = {
  'open-schedule': 'group-schedule',
  'open-tasks': 'group-tasks',
  'open-notes': 'group-notes',
};

/**
 * Runs what the system asks of the native apps from outside them: the quick
 * actions of the app's icon, App Shortcuts and Siri, and tapped Spotlight
 * results. Like the app's own shortcuts, an action goes to the group the user
 * had open last, or the first one that allows it. Signed out, the app shows
 * the sign-in and does nothing else.
 */
export function useNativeActions() {
  const router = useRouter();
  const { isLoggedIn } = useSession();
  const { withGroup, groupPageRoute } = useGroupAction();
  const taskFormModal = useTaskFormModal();
  const noteFormModal = useNoteFormModal();

  const uploadGroupId = ref('');
  const { uploadFiles } = useGroupFileUpload(uploadGroupId);

  /** An action that launched the app waits for the page it starts on. */
  async function whenSignedIn(): Promise<boolean> {
    await router.isReady();
    return isLoggedIn.value;
  }

  async function runAction(action: NativeAction): Promise<void> {
    if (!(await whenSignedIn())) return;
    const page = OPENED_PAGES[action];
    if (page) {
      await router.push(groupPageRoute(page)).catch(() => undefined);
      return;
    }
    if (action === 'new-task') {
      withGroup((groupId) => taskFormModal.openNew(groupId), 'create_items');
    } else if (action === 'new-note') {
      withGroup((groupId) => noteFormModal.openNew(groupId), 'create_notes');
    } else if (action === 'upload-files') {
      const { pickNativeFiles } = await import('@/shell/utils/nativeActions');
      withGroup(
        (groupId) => {
          uploadGroupId.value = groupId;
          void uploadFiles({ pick: pickNativeFiles });
        },
        ['create_notes', 'create_items'],
      );
    }
  }

  /** Opens a page of the app, such as a Spotlight result's. */
  async function openPath(path: string): Promise<void> {
    const appUrl: string = import.meta.env.VITE_APP_URL;
    const location = appLinkLocation(new URL(path, appUrl), appUrl);
    if (!location || !(await whenSignedIn())) return;
    await router.push(location).catch(() => undefined);
  }

  return { runAction, openPath };
}
