import { computed, watch, shallowRef } from 'vue';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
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
 * actions of the app's icon and widgets, App Shortcuts and Siri, and tapped Spotlight
 * results. Like the app's own shortcuts, an action goes to the group the user
 * had open last, unless a widget is set to another, or the first one that allows it. Signed out, the app shows
 * the sign-in and does nothing else.
 */
export function useNativeActions() {
  const router = useRouter();
  const { isLoggedIn } = useSession();
  const { withGroup, groupPageRoute } = useGroupAction();
  const taskFormModal = useTaskFormModal();
  const noteFormModal = useNoteFormModal();

  const uploadFiles = useGroupFileUpload();

  const review = useGroupUploadModal();
  const pending = shallowRef<
    Array<{ pick: () => Promise<File[]>; groupId?: string }>
  >([]);
  const reading = shallowRef(false);
  const draftOpen = computed(
    () => review.isOpen || taskFormModal.isOpen || noteFormModal.isOpen,
  );

  function receiveFiles(pick: () => Promise<File[]>, groupId?: string) {
    pending.value = [...pending.value, { pick, groupId }];
  }

  // A share may arrive before sign-in, or while another draft is open.
  watch(
    () =>
      isLoggedIn.value &&
      !reading.value &&
      !draftOpen.value &&
      pending.value[0],
    async (next) => {
      if (!next) return;
      reading.value = true;
      pending.value = pending.value.slice(1);
      await router.isReady();
      let selection: Promise<unknown> | undefined;
      if (isLoggedIn.value)
        withGroup(
          (id) => {
            selection = uploadFiles(id, next.pick);
          },
          ['create_notes', 'create_items'],
          next.groupId,
        );
      await selection;
      reading.value = false;
    },
  );

  /** An action that launched the app waits for the page it starts on. */
  async function whenSignedIn(): Promise<boolean> {
    await router.isReady();
    return isLoggedIn.value;
  }

  async function runAction(
    action: NativeAction,
    groupId?: string,
  ): Promise<void> {
    if (!(await whenSignedIn())) return;
    const page = OPENED_PAGES[action];
    if (page) {
      await router.push(groupPageRoute(page)).catch(() => undefined);
      return;
    }
    if (action === 'upload-files') {
      const { pickNativeFiles } = await import('@/shell/utils/nativeActions');
      receiveFiles(pickNativeFiles);
      return;
    }
    // A second tap from the home screen must never replace unsaved work.
    if (reading.value || draftOpen.value) return;
    if (action === 'scan-documents') {
      const { scanNativeDocuments } =
        await import('@/shell/utils/nativeActions');
      receiveFiles(scanNativeDocuments, groupId);
    } else if (action === 'new-task') {
      withGroup(
        (id) => taskFormModal.openNew(id, { prefill: { focusTitle: true } }),
        'create_items',
        groupId,
      );
    } else if (action === 'new-note') {
      withGroup(
        (id) => noteFormModal.openNew(id, { prefill: { focusTitle: true } }),
        'create_notes',
        groupId,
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

  return { runAction, openPath, receiveFiles };
}
