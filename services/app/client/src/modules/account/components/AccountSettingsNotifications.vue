<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useGroupNotifications } from '@/modules/account/composables/useGroupNotifications';
import { useGroups } from '@/modules/groups/composables/useGroups';

const { t } = useI18n();
const { settings, updateSetting } = usePageSettings('notifications');
const { userGroups } = useGroups();
const { setGroupNotifications } = useGroupNotifications();
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="list-bleed">
      <BaseList
        :label="t('account.settings.notifications.schedule_changes.label')"
        :desc="t('account.settings.notifications.schedule_changes.description')"
        toggle
        :checked="settings.scheduleChanges"
        @update:checked="void updateSetting('scheduleChanges', $event)"
      />
      <BaseList
        :label="t('account.settings.notifications.announcements.label')"
        :desc="t('account.settings.notifications.announcements.description')"
        toggle
        :separator="false"
        :checked="settings.announcements"
        @update:checked="void updateSetting('announcements', $event)"
      />
    </section>

    <BaseSection
      v-if="userGroups.length > 0"
      :title="t('account.settings.notifications.groups.title')"
      :description="t('account.settings.notifications.groups.description')"
    >
      <div class="list-bleed">
        <BaseList
          v-for="(group, index) in userGroups"
          :key="group.id"
          :label="group.name"
          toggle
          :icon-width="8"
          :separator="index !== userGroups.length - 1"
          :checked="group.notifications"
          @update:checked="setGroupNotifications(group.id, $event)"
        >
          <template #icon>
            <BaseAvatar
              :name="group.name"
              :picture="group.avatarUrl"
              :size="8"
            />
          </template>
        </BaseList>
      </div>
    </BaseSection>
  </div>
</template>
