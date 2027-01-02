<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  AnnouncementIcon,
  InviteIcon,
  LeaveIcon,
  SettingsIcon,
} from '@/common/icons';
import { useAnnouncementFeed } from '@/modules/announcements/composables/useAnnouncementFeed';
import { useAnnouncementListModal } from '@/modules/announcements/stores/useAnnouncementListModal';
import { useHasCourses } from '@/modules/courses/composables/useHasCourses';
import { useGroupMenuActions } from '@/modules/groups/composables/useGroupMenuActions';
import {
  useGroups,
  type UserGroup,
} from '@/modules/groups/composables/useGroups';
import GroupMenuPersonalization from './GroupMenuPersonalization.vue';

const props = defineProps<{ group: UserGroup }>();

const emit = defineEmits<{
  /** An item was chosen that leads out of the menu. */
  (e: 'chosen'): void;
}>();

const { t } = useI18n();
const { activeGroupId } = useGroups();
const { groupAnnouncements } = useAnnouncementFeed();
const announcementsModal = useAnnouncementListModal();
const hasCourses = useHasCourses(() => props.group.id);
const {
  pending,
  canInviteMembers,
  inviteMembers,
  openGroupSettings,
  leaveGroup,
} = useGroupMenuActions();

/** Only the announcements of the group on screen are loaded. */
const hasAnnouncements = computed(
  () =>
    props.group.id === activeGroupId.value &&
    (groupAnnouncements.value.length > 0 ||
      props.group.effectivePermissions.includes('manage_announcements')),
);

function choose(action: () => void) {
  emit('chosen');
  action();
}
</script>

<!-- What a member does with the group whose menu this is, below what the menu
     offers for other groups. -->
<template>
  <BaseMenuDivider />

  <BaseMenuButton
    v-if="canInviteMembers(group)"
    :icon="InviteIcon"
    @click="choose(() => inviteMembers(group.id))"
  >
    {{ t('groups.actions.invite') }}
  </BaseMenuButton>

  <BaseMenuButton
    v-if="hasAnnouncements"
    :icon="AnnouncementIcon"
    @click="choose(() => announcementsModal.show())"
  >
    {{ t('announcements.title') }}
  </BaseMenuButton>

  <BaseMenuButton
    :icon="SettingsIcon"
    @click="choose(() => openGroupSettings(group.id))"
  >
    {{ t('groups.settings.title') }}
  </BaseMenuButton>

  <GroupMenuPersonalization v-if="hasCourses" :group-id="group.id" />

  <BaseMenuDivider />

  <BaseMenuButton
    :icon="LeaveIcon"
    danger
    :disabled="pending"
    @click="choose(() => void leaveGroup(group))"
  >
    {{ t('groups.actions.leave') }}
  </BaseMenuButton>
</template>
