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
    <section class="flex flex-col -mx-6">
      <BaseList
        toggle
        :checked="settings.scheduleChanges"
        @update:checked="void updateSetting('scheduleChanges', $event)"
      >
        <template #label>
          {{ t('account.settings.notifications.schedule_changes.label') }}
        </template>
        <template #desc>
          {{ t('account.settings.notifications.schedule_changes.description') }}
        </template>
      </BaseList>
      <BaseList
        toggle
        :separator="false"
        :checked="settings.announcements"
        @update:checked="void updateSetting('announcements', $event)"
      >
        <template #label>
          {{ t('account.settings.notifications.announcements.label') }}
        </template>
        <template #desc>
          {{ t('account.settings.notifications.announcements.description') }}
        </template>
      </BaseList>
    </section>

    <section v-if="userGroups.length > 0" class="flex flex-col gap-2">
      <h3>{{ t('account.settings.notifications.groups.title') }}</h3>
      <p class="text-sm/relaxed text-on-ghost-muted m-0">
        {{ t('account.settings.notifications.groups.description') }}
      </p>

      <div class="flex flex-col -mx-6">
        <BaseList
          v-for="(group, index) in userGroups"
          :key="group.id"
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
          <template #label>
            {{ group.name }}
          </template>
        </BaseList>
      </div>
    </section>
  </div>
</template>
