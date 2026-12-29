<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useReturnRoute } from '@/common/composables/useReturnRoute';
import { useSettingsPanes } from '@/common/composables/useSettingsPanes';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroupSettingsAccess } from '@/modules/groups/composables/useGroupSettingsAccess';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  GROUP_SETTINGS_PAGES,
  settingsPageLabel,
} from '@/modules/groups/utils/settingsPages';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';

import GroupSettingsMembers from '@/modules/groups/components/GroupSettingsMembers.vue';
import GroupSettingsMembersDetail from '@/modules/groups/components/GroupSettingsMembersDetail.vue';
import GroupSettingsMembersBanned from '@/modules/groups/components/GroupSettingsMembersBanned.vue';
import GroupSettingsPermissions from '@/modules/groups/components/GroupSettingsPermissions.vue';
import GroupSettingsSchedule from '@/modules/groups/components/GroupSettingsSchedule.vue';
import GroupSettingsAnnouncements from '@/modules/groups/components/GroupSettingsAnnouncements.vue';
import GroupSettingsSubjects from '@/modules/groups/components/GroupSettingsSubjects.vue';
import GroupSettingsSubjectsDetail from '@/modules/groups/components/GroupSettingsSubjectsDetail.vue';
import GroupSettingsGeneral from '@/modules/groups/components/GroupSettingsGeneral.vue';
import GroupSettingsGeneralType from '@/modules/groups/components/GroupSettingsGeneralType.vue';
import GroupSettingsGeneralRegion from '@/modules/groups/components/GroupSettingsGeneralRegion.vue';
import GroupSettingsAppearance from '@/modules/groups/components/GroupSettingsAppearance.vue';
import GroupSettingsMyCourses from '@/modules/groups/components/GroupSettingsMyCourses.vue';

const route = useRoute();
const { t } = useI18n();
const groupId = useGroupPageId();
const { activeGroup } = useGroups();
const { hasOwnerRights } = useGroupSettingsAccess();

const { tab, subTab, tabs, shownPage, shownTab, paneKey, direction, goUp } =
  useSettingsPanes(GROUP_SETTINGS_PAGES, {
    name: 'group-admin',
    params: { groupId },
  });

const { leave: leaveSettings, canReturn } = useReturnRoute({
  name: 'group-home',
  params: { groupId },
});

// A detail opened from another page, such as a member opened from a task,
// steps back to that page rather than into the settings around it.
const enteredAtDetail = !!subTab.value;
const entryPath = route.fullPath;

function goBack() {
  if (enteredAtDetail && canReturn && route.fullPath === entryPath) {
    leaveSettings();
  } else {
    goUp();
  }
}

/** What is below the members and no page of its own is one of them. */
const memberUserId = computed(() =>
  tab.value === 'members' && !shownPage.value ? subTab.value : null,
);

/** The schedule's lessons share the page with the panel they are edited in. */
const isEditingLessons = computed(
  () => tab.value === 'schedule' && subTab.value === 'lessons',
);

const title = computed(() => {
  if (memberUserId.value) return t('groups.members.detail.title');
  if (tab.value === 'subjects' && subTab.value) {
    return t('courses.subject.title');
  }
  const page = shownPage.value ?? shownTab.value;
  return page ? t(settingsPageLabel(page, activeGroup.value)) : '';
});

useHeaderOverlay(() =>
  tab.value
    ? { title: title.value, back: goBack, isWide: isEditingLessons.value }
    : { title: t('groups.settings.title'), back: leaveSettings },
);
</script>

<template>
  <BasePaneTransition :pane-key="paneKey" :direction="direction">
    <template v-if="!tab">
      <div class="flex-1 px-6 py-4">
        <div class="mx-auto flex max-w-settings flex-col">
          <GroupSettingsAppearance class="pb-6" />

          <div class="list-bleed">
            <BaseList
              v-for="(page, index) in tabs"
              :key="page.tab"
              :icon="page.icon"
              :label="t(page.label)"
              :separator="index !== tabs.length - 1"
              :to="{ name: 'group-admin', params: { groupId, tab: page.tab } }"
            />
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="flex flex-1 flex-col p-6 pt-4 md:py-8">
        <div
          class="flex w-full flex-1 flex-col mx-auto"
          :class="isEditingLessons ? 'max-w-350' : 'max-w-settings'"
        >
          <GroupSettingsMyCourses v-if="tab === 'courses'" />

          <GroupSettingsMembersDetail
            v-else-if="memberUserId"
            :user-id="memberUserId"
          />
          <GroupSettingsMembersBanned
            v-else-if="tab === 'members' && subTab === 'banned'"
          />
          <GroupSettingsMembers v-else-if="tab === 'members'" />

          <GroupSettingsSchedule v-else-if="tab === 'schedule'" />

          <GroupSettingsAnnouncements v-else-if="tab === 'announcements'" />

          <GroupSettingsSubjectsDetail
            v-else-if="tab === 'subjects' && subTab"
            :subject-id="subTab"
          />
          <GroupSettingsSubjects v-else-if="tab === 'subjects'" />

          <GroupSettingsPermissions
            v-else-if="tab === 'permissions'"
            :can-manage="hasOwnerRights"
          />

          <GroupSettingsGeneralType
            v-else-if="tab === 'general' && subTab === 'type'"
          />
          <GroupSettingsGeneralRegion
            v-else-if="tab === 'general' && subTab === 'region'"
          />
          <GroupSettingsGeneral v-else-if="tab === 'general'" />
        </div>
      </div>
    </template>
  </BasePaneTransition>
</template>
