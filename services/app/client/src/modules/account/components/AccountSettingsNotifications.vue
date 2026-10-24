<script setup lang="ts">
import { BellOff, Smartphone } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { isNativeApp } from '@/api/platform';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useNotificationPermission } from '@/modules/notifications/composables/useNotificationPermission';
import type { NotificationPreferences } from '@/modules/notifications/types';

const { t } = useI18n();
const { settings, updateSetting } = usePageSettings('notifications');
const { permission, turnOn, openSettings } = useNotificationPermission();

/** Turning a kind on is when the system asks, if it never did. */
async function toggle(
  kind: keyof NotificationPreferences,
  on: boolean,
): Promise<void> {
  await updateSetting(kind, on);
  if (on && permission.value === 'prompt') await turnOn();
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.notifications.groups') }}</h3>

      <BaseNotice :show="!isNativeApp" :icon="Smartphone" :dismissible="false">
        {{ t('account.settings.notifications.notices.web') }}
      </BaseNotice>
      <BaseNotice
        :show="permission === 'denied'"
        :icon="BellOff"
        :dismissible="false"
      >
        <span>{{ t('account.settings.notifications.notices.denied') }}</span>
        <BaseLink inline @click="openSettings">
          {{ t('account.settings.notifications.actions.open_settings') }}
        </BaseLink>
      </BaseNotice>
      <BaseNotice
        :show="permission === 'prompt'"
        :icon="BellOff"
        :dismissible="false"
      >
        <span>{{ t('account.settings.notifications.notices.prompt') }}</span>
        <BaseLink inline @click="turnOn">
          {{ t('account.settings.notifications.actions.turn_on') }}
        </BaseLink>
      </BaseNotice>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          toggle
          :checked="settings.announcements"
          @update:checked="toggle('announcements', $event)"
        >
          <template #label>
            {{ t('account.settings.notifications.announcements.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.notifications.announcements.description') }}
          </template>
        </BaseList>

        <BaseList
          toggle
          :separator="false"
          :checked="settings.scheduleChanges"
          @update:checked="toggle('scheduleChanges', $event)"
        >
          <template #label>
            {{ t('account.settings.notifications.schedule_changes.label') }}
          </template>
          <template #desc>
            {{
              t('account.settings.notifications.schedule_changes.description')
            }}
          </template>
        </BaseList>
      </div>
    </section>
  </div>
</template>
