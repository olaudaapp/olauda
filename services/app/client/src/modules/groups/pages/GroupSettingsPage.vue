<script setup lang="ts">
import { markRaw, computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
  CalendarDays,
  Megaphone,
  UsersRound,
  Key,
  Library,
  Cog,
  GraduationCap,
} from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import { useGroupSettingsAccess } from '@/modules/groups/composables/useGroupSettingsAccess';
import { useReturnRoute } from '@/common/composables/useReturnRoute';
import type { NavListItem } from '@/common/types';

import GroupSettingsMembers from '@/modules/groups/components/GroupSettingsMembers.vue';
import GroupSettingsMembersDetail from '@/modules/groups/components/GroupSettingsMembersDetail.vue';
import GroupSettingsMembersBanned from '@/modules/groups/components/GroupSettingsMembersBanned.vue';
import GroupSettingsMembersInvites from '@/modules/groups/components/GroupSettingsMembersInvites.vue';
import GroupSettingsPermissions from '@/modules/groups/components/GroupSettingsPermissions.vue';
import GroupSettingsSchedule from '@/modules/groups/components/GroupSettingsSchedule.vue';
import GroupSettingsScheduleLessons from '@/modules/groups/components/GroupSettingsScheduleLessons.vue';
import GroupSettingsScheduleConfig from '@/modules/groups/components/GroupSettingsScheduleConfig.vue';
import GroupSettingsScheduleChanges from '@/modules/groups/components/GroupSettingsScheduleChanges.vue';
import GroupSettingsAnnouncements from '@/modules/groups/components/GroupSettingsAnnouncements.vue';
import GroupSettingsSubjects from '@/modules/groups/components/GroupSettingsSubjects.vue';
import GroupSettingsGeneral from '@/modules/groups/components/GroupSettingsGeneral.vue';
import GroupSettingsGeneralType from '@/modules/groups/components/GroupSettingsGeneralType.vue';
import GroupSettingsGeneralRegion from '@/modules/groups/components/GroupSettingsGeneralRegion.vue';
import GroupSettingsAppearance from '@/modules/groups/components/GroupSettingsAppearance.vue';
import GroupSettingsMyCourses from '@/modules/groups/components/GroupSettingsMyCourses.vue';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();

const groupId = useGroupPageId();

// Returning to a settings page would bounce between the two pages' back buttons.
const { leave: leaveSettings, canReturn } = useReturnRoute(
  () => ({
    name: 'group-home',
    params: { groupId },
  }),
  ['group-admin', 'account-settings'],
);

// A detail opened from another page, such as a member opened from a task,
// steps back to that page rather than into the settings around it.
const enteredAtDetail = !!route.params.subTab;
const entryPath = route.fullPath;

const MEMBER_SUBPAGES = new Set(['banned', 'invites']);
const memberUserId = computed(() => {
  const subTab = route.params.subTab;
  return route.params.tab === 'members' &&
    typeof subTab === 'string' &&
    !MEMBER_SUBPAGES.has(subTab)
    ? subTab
    : null;
});

const activeTab = computed<string>({
  get() {
    return (route.params.tab as string) || '';
  },
  set(val) {
    if (val) {
      void router.push({
        name: 'group-admin',
        params: { groupId, tab: val },
      });
    } else {
      void router.push({
        name: 'group-admin',
        params: { groupId },
      });
    }
  },
});

const { hasOwnerRights } = useGroupSettingsAccess();

const navItems = computed<NavListItem[]>(() => [
  {
    id: 'courses',
    label: t('courses.my_courses.title'),
    icon: markRaw(GraduationCap),
  },
  {
    id: 'general',
    label: t('groups.settings.general.title'),
    icon: markRaw(Cog),
  },
  {
    id: 'members',
    label: t('groups.members.title'),
    icon: markRaw(UsersRound),
  },
  {
    id: 'permissions',
    label: t('groups.permissions.title'),
    icon: markRaw(Key),
  },
  {
    id: 'schedule',
    label: t('schedule.title'),
    icon: markRaw(CalendarDays),
  },
  {
    id: 'subjects',
    label: t('courses.subject_list.title'),
    icon: markRaw(Library),
  },
  {
    id: 'announcements',
    label: t('announcements.title'),
    icon: markRaw(Megaphone),
  },
]);

const transitionDirection = ref<'forward' | 'backward'>('forward');

const paneKey = computed(() =>
  activeTab.value
    ? [activeTab.value, route.params.subTab].filter(Boolean).join('-')
    : 'master',
);

const activeTabLabel = computed(() => {
  if (route.params.tab === 'subjects' && route.params.subTab) {
    return t('courses.subject.title');
  }
  if (route.params.tab === 'members' && route.params.subTab === 'banned') {
    return t('groups.members.banned.title');
  }
  if (route.params.tab === 'members' && route.params.subTab === 'invites') {
    return t('groups.invites.title');
  }
  if (route.params.tab === 'schedule' && route.params.subTab === 'lessons') {
    return t('schedule.editor.lessons');
  }
  if (route.params.tab === 'schedule' && route.params.subTab === 'setup') {
    return t('schedule.config.title');
  }
  if (route.params.tab === 'schedule' && route.params.subTab === 'changes') {
    return t('schedule.changes.title');
  }
  if (route.params.tab === 'general' && route.params.subTab === 'type') {
    return t('groups.settings.type.title');
  }
  if (route.params.tab === 'general' && route.params.subTab === 'region') {
    return t('groups.settings.region.title');
  }
  if (memberUserId.value) {
    return t('groups.members.detail.title');
  }
  const item = navItems.value.find((n) => n.id === activeTab.value);
  return item ? item.label : '';
});

watch(
  () => ({
    tab: route.params.tab as string | undefined,
    subTab: route.params.subTab as string | undefined,
  }),
  (newVal, oldVal) => {
    if (newVal.tab !== oldVal?.tab) {
      if (newVal.tab && !oldVal?.tab) {
        transitionDirection.value = 'forward';
      } else if (!newVal.tab && oldVal?.tab) {
        transitionDirection.value = 'backward';
      }
    } else if (newVal.subTab !== oldVal?.subTab) {
      if (newVal.subTab && !oldVal?.subTab) {
        transitionDirection.value = 'forward';
      } else if (!newVal.subTab && oldVal?.subTab) {
        transitionDirection.value = 'backward';
      }
    }
  },
);

function goBack() {
  if (enteredAtDetail && canReturn && route.fullPath === entryPath) {
    leaveSettings();
    return;
  }
  transitionDirection.value = 'backward';
  if (route.params.subTab) {
    void router.push({
      name: 'group-admin',
      params: { groupId, tab: activeTab.value },
    });
  } else {
    activeTab.value = '';
  }
}

useHeaderOverlay(() =>
  activeTab.value
    ? { title: activeTabLabel.value, back: goBack }
    : { title: t('groups.settings.title'), back: leaveSettings },
);
</script>

<template>
  <BasePaneTransition :pane-key="paneKey" :direction="transitionDirection">
    <template v-if="!activeTab">
      <div class="flex-1 py-4 md:p-4">
        <div class="flex flex-col max-w-200 mx-auto">
          <GroupSettingsAppearance class="px-6 md:px-3.5 pb-6" />

          <BaseList
            v-for="(item, index) in navItems"
            :key="item.id"
            :separator="index !== navItems.length - 1"
            :to="{ name: 'group-admin', params: { groupId, tab: item.id } }"
          >
            <template #icon>
              <component :is="item.icon" :size="20" :stroke-width="1.8" />
            </template>
            <template #label>
              {{ item.label }}
            </template>
          </BaseList>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="flex flex-1 flex-col p-6 pt-4 md:py-8">
        <div class="flex w-full max-w-250 flex-1 flex-col mx-auto">
          <GroupSettingsMyCourses v-if="activeTab === 'courses'" />

          <GroupSettingsMembers
            v-if="activeTab === 'members' && !route.params.subTab"
          />

          <GroupSettingsMembersDetail
            v-else-if="memberUserId"
            :user-id="memberUserId"
          />

          <GroupSettingsMembersBanned
            v-else-if="
              activeTab === 'members' && route.params.subTab === 'banned'
            "
          />

          <GroupSettingsMembersInvites
            v-else-if="
              activeTab === 'members' && route.params.subTab === 'invites'
            "
          />

          <GroupSettingsSchedule
            v-if="activeTab === 'schedule' && !route.params.subTab"
          />

          <GroupSettingsScheduleLessons
            v-else-if="
              activeTab === 'schedule' && route.params.subTab === 'lessons'
            "
          />

          <GroupSettingsScheduleConfig
            v-else-if="
              activeTab === 'schedule' && route.params.subTab === 'setup'
            "
          />

          <GroupSettingsScheduleChanges
            v-else-if="
              activeTab === 'schedule' && route.params.subTab === 'changes'
            "
          />

          <GroupSettingsAnnouncements v-if="activeTab === 'announcements'" />

          <GroupSettingsSubjects v-if="activeTab === 'subjects'" />

          <GroupSettingsPermissions
            v-if="activeTab === 'permissions'"
            :can-manage="hasOwnerRights"
          />

          <GroupSettingsGeneral
            v-if="activeTab === 'general' && !route.params.subTab"
          />

          <GroupSettingsGeneralType
            v-else-if="
              activeTab === 'general' && route.params.subTab === 'type'
            "
          />

          <GroupSettingsGeneralRegion
            v-else-if="
              activeTab === 'general' && route.params.subTab === 'region'
            "
          />
        </div>
      </div>
    </template>
  </BasePaneTransition>
</template>
