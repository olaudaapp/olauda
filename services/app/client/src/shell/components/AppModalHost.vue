<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { storeToRefs } from 'pinia';
import { useAnnouncementFormModal } from '@/modules/announcements/stores/useAnnouncementFormModal';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useCreateGroupModal } from '@/modules/groups/stores/useCreateGroupModal';
import { useDeleteAccountModal } from '@/modules/account/stores/useDeleteAccountModal';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import { useInviteModal } from '@/modules/groups/stores/useInviteModal';
import { useReauth } from '@/modules/auth/composables/useReauth';
import { useSearchModal } from '@/modules/search/stores/useSearchModal';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { setReauthHandler } from '@/api/reauth';
import { setAiConsentHandler } from '@/api/aiConsent';
import { useAiProcessing } from '@/modules/account/composables/useAiProcessing';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useLogout } from '@/modules/auth/composables/useLogout';

// Modals are split out of the entry chunk so they never delay first paint,
// and stay unmounted until first opened so their chunks are only fetched when
// needed (and stay mounted afterward so close animations keep working).
const loadSearchPalette = () =>
  import('@/modules/search/components/SearchPalette.vue');

const SearchPalette = defineAsyncComponent(loadSearchPalette);
const TaskFormModal = defineAsyncComponent(
  () => import('@/modules/tasks/components/TaskFormModal.vue'),
);
const NoteFormModal = defineAsyncComponent(
  () => import('@/modules/notes/components/NoteFormModal.vue'),
);
const AccountDeleteModal = defineAsyncComponent(
  () => import('@/modules/account/components/AccountDeleteModal.vue'),
);
const GroupCreateModal = defineAsyncComponent(
  () => import('@/modules/groups/components/GroupCreateModal.vue'),
);
const GroupInviteModal = defineAsyncComponent(
  () => import('@/modules/groups/components/GroupInviteModal.vue'),
);
const AnnouncementFormModal = defineAsyncComponent(
  () => import('@/modules/announcements/components/AnnouncementFormModal.vue'),
);
const AnnouncementListModal = defineAsyncComponent(
  () => import('@/modules/announcements/components/AnnouncementListModal.vue'),
);
const TaskFileViewer = defineAsyncComponent(
  () => import('@/modules/tasks/components/TaskFileViewer.vue'),
);
const BaseConfirmModal = defineAsyncComponent(
  () => import('@/common/components/BaseConfirmModal.vue'),
);

/** Latches true the first time a modal opens, keeping it off the initial load. */
function useMountedOnceOpened(isOpen: () => boolean) {
  const mounted = ref(isOpen());
  if (!mounted.value) {
    const stop = watch(isOpen, (open) => {
      if (!open) return;
      mounted.value = true;
      stop();
    });
  }
  return mounted;
}

// Prefetch the search palette once the browser is idle so it never competes
// with the initial page load while still feeling instant when invoked.
onMounted(() => {
  const prefetch = () => void loadSearchPalette().catch(() => {});
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(prefetch, { timeout: 3000 });
    onUnmounted(() => window.cancelIdleCallback(handle));
  } else {
    const handle = window.setTimeout(prefetch, 1500);
    onUnmounted(() => window.clearTimeout(handle));
  }
});

const { t } = useI18n();
const toast = useToast();

const userStore = useUserStore();
const { user } = storeToRefs(userStore);
const performLogout = useLogout();

// Mirrors MOBILE_BREAKPOINT in useViewport.ts without pulling @vueuse/core
// into the entry chunk.
const mobileQuery = window.matchMedia('(width < 768px)');
const isMobile = ref(mobileQuery.matches);
const onMobileChange = (event: MediaQueryListEvent) => {
  isMobile.value = event.matches;
};
mobileQuery.addEventListener('change', onMobileChange);
onUnmounted(() => mobileQuery.removeEventListener('change', onMobileChange));

// On phones the search grows out of the header (SearchHeaderOverlay). Its
// parts animate on their own, so the transition is told the longest one.
const searchModal = useSearchModal();
const searchTransition = computed(() => {
  // The finger drives both directions of a preview. Only an opened search
  // uses the timed transitions, including its eventual exit.
  if (!searchModal.isVisible) return { css: false };
  return isMobile.value
    ? { name: 'header-search', duration: { enter: 500, leave: 300 } }
    : { name: 'fade-scale' };
});

const taskForm = useTaskFormModal();
const noteForm = useNoteFormModal();
const announcementForm = useAnnouncementFormModal();
const announcements = useAnnouncementListModal();
const fileViewer = useFileViewerModal();
const deleteAccount = useDeleteAccountModal();
const createGroup = useCreateGroupModal();
const invite = useInviteModal();
const confirmModal = useConfirmModal();
const { confirmReauth } = useReauth();

const announcementsMounted = useMountedOnceOpened(() => announcements.isOpen);
const fileViewerMounted = useMountedOnceOpened(() => fileViewer.isOpen);
const deleteAccountMounted = useMountedOnceOpened(() => deleteAccount.isOpen);
const createGroupMounted = useMountedOnceOpened(() => createGroup.isOpen);
const confirmMounted = useMountedOnceOpened(() => confirmModal.isOpen);

// Requests that need a recent sign-in send the user straight to the
// authorization server and resume once confirmed.
setReauthHandler(confirmReauth);
onUnmounted(() => setReauthHandler(null));

// Requests the API refuses for handing content to Google Gemini without the
// member's permission ask for it and are repeated once it is saved.
const { confirmAiProcessing } = useAiProcessing();
setAiConsentHandler(confirmAiProcessing);
onUnmounted(() => setAiConsentHandler(null));

// A new entry is confirmed only when the form was opened away from the list
// that shows it; edits change what is already on screen.
function onTaskFormSuccess() {
  const payload = taskForm.payload;
  if (payload && !payload.item && payload.confirm) {
    toast(t('tasks.success.create'));
  }
  taskForm.close();
}

function onNoteFormSuccess() {
  const payload = noteForm.payload;
  if (payload && !payload.note && payload.confirm) {
    toast(t('notes.success.create'));
  }
  noteForm.close();
}

function onAnnouncementFormSuccess() {
  if (announcementForm.payload?.confirm) {
    toast(t('announcements.success.publish'));
  }
  announcementForm.close();
}

async function logout() {
  await performLogout();
}

async function onAccountDeleted() {
  await logout();
  deleteAccount.close();
}

function onAccountDeleteError(msg: string) {
  toast.error(msg);
}
</script>

<template>
  <Teleport to="body">
    <Transition
      v-bind="searchTransition"
      appear
      @after-leave="searchModal.onHidden()"
    >
      <SearchPalette
        v-if="searchModal.isOpen || searchModal.isPulling"
        @cancel="searchModal.close()"
      />
    </Transition>
  </Teleport>

  <TaskFormModal
    v-if="taskForm.payload"
    :key="taskForm.key"
    :group-id="taskForm.payload.groupId"
    :local="taskForm.payload.local"
    :open="taskForm.isOpen"
    :initial-category="taskForm.payload.category"
    :prefill="taskForm.payload.prefill"
    :initial="taskForm.payload.item"
    @cancel="taskForm.close()"
    @success="onTaskFormSuccess"
  />

  <NoteFormModal
    v-if="noteForm.payload"
    :key="noteForm.key"
    :group-id="noteForm.payload.groupId"
    :local="noteForm.payload.local"
    :open="noteForm.isOpen"
    :prefill="noteForm.payload.prefill"
    :initial="noteForm.payload.note"
    @cancel="noteForm.close()"
    @success="onNoteFormSuccess"
  />

  <AnnouncementFormModal
    v-if="announcementForm.payload"
    :key="announcementForm.key"
    :group-id="announcementForm.payload.groupId"
    :local="announcementForm.payload.local"
    :open="announcementForm.isOpen"
    @cancel="announcementForm.close()"
    @success="onAnnouncementFormSuccess"
  />

  <AnnouncementListModal
    v-if="announcementsMounted"
    :open="announcements.isOpen"
    :origin="announcements.payload?.origin ?? null"
    @cancel="announcements.close()"
  />

  <!-- Mounted on first open and kept mounted afterward so its close animation
       still reads the files. -->
  <TaskFileViewer
    v-if="fileViewerMounted"
    :visible="fileViewer.isOpen"
    :files="fileViewer.payload?.files ?? []"
    :initial-index="fileViewer.payload?.initialIndex ?? 0"
    :origin="fileViewer.payload?.origin"
    :menu="fileViewer.payload?.menu"
    @cancel="fileViewer.close()"
  />

  <AccountDeleteModal
    v-if="deleteAccountMounted"
    :open="deleteAccount.isOpen"
    :email="user?.email || ''"
    @cancel="deleteAccount.close()"
    @deleted="onAccountDeleted"
    @error="onAccountDeleteError"
  />

  <GroupCreateModal
    v-if="createGroupMounted"
    :open="createGroup.isOpen"
    @cancel="createGroup.close()"
  />

  <GroupInviteModal
    v-if="invite.payload"
    :open="invite.isOpen"
    :token="invite.payload.token"
    :group-id="invite.payload.groupId"
    @cancel="invite.close()"
  />

  <!-- Always lifted: the forms above mount only when opened, so they teleport
       after this dialog and would cover it at the same layer. Lifting it also
       keeps it above the file viewer, the one overlay that raises it. -->
  <BaseConfirmModal
    v-if="confirmMounted"
    :open="confirmModal.isOpen"
    elevated
    :title="confirmModal.options.title"
    :submit-text="confirmModal.options.submitText"
    :danger="confirmModal.options.danger"
    @confirm="confirmModal.answer(true)"
    @cancel="confirmModal.answer(false)"
  >
    {{ confirmModal.options.content }}
  </BaseConfirmModal>
</template>
