<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { useReturnRoute } from '@/common/composables/useReturnRoute';
import { useSettingsPanes } from '@/common/composables/useSettingsPanes';
import { useDeleteAccountModal } from '@/modules/account/stores/useDeleteAccountModal';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { ACCOUNT_SETTINGS_PAGES } from '@/modules/account/utils/settingsPages';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useHeaderOverlay } from '@/shell/composables/useHeaderOverlay';
import AccountSettingsSecurity from '@/modules/account/components/AccountSettingsSecurity.vue';
import AccountSettingsAccount from '@/modules/account/components/AccountSettingsAccount.vue';
import AccountSettingsHome from '@/modules/account/components/AccountSettingsHome.vue';
import AccountSettingsGeneral from '@/modules/account/components/AccountSettingsGeneral.vue';
import AccountSettingsAppearance from '@/modules/account/components/AccountSettingsAppearance.vue';
import AccountSettingsTasks from '@/modules/account/components/AccountSettingsTasks.vue';
import AccountSettingsNotifications from '@/modules/account/components/AccountSettingsNotifications.vue';
import AccountSettingsProfile from '@/modules/account/components/AccountSettingsProfile.vue';
import AppLegalLinks from '@/shell/components/AppLegalLinks.vue';
import { isNativeApp } from '@/api/platform';

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());
const deleteAccountModal = useDeleteAccountModal();
const { homeRoute } = useGroups();
const { leave: leaveSettings } = useReturnRoute(homeRoute);

const { tab, tabs, shownPage, shownTab, paneKey, direction, goUp } =
  useSettingsPanes(ACCOUNT_SETTINGS_PAGES, { name: 'account-settings' });

const title = computed(() => {
  const page = shownPage.value ?? shownTab.value;
  return page ? t(page.label) : '';
});

useHeaderOverlay(() =>
  tab.value
    ? { title: title.value, back: goUp }
    : { title: t('account.settings.title'), back: leaveSettings },
);
</script>

<template>
  <BasePaneTransition :pane-key="paneKey" :direction="direction">
    <template v-if="!tab">
      <div class="flex-1 px-6 py-4">
        <div class="mx-auto flex max-w-settings flex-col">
          <AccountSettingsProfile class="pb-6" />

          <div class="list-bleed">
            <BaseList
              v-for="(page, index) in tabs"
              :key="page.tab"
              :icon="page.icon"
              :label="t(page.label)"
              :separator="index !== tabs.length - 1"
              :to="{ name: 'account-settings', params: { tab: page.tab } }"
            />
          </div>

          <AppLegalLinks class="mt-8 mb-4" />
        </div>
      </div>
    </template>

    <template v-else>
      <div class="flex-1 p-6 pt-4 md:py-8">
        <div class="w-full max-w-settings mx-auto">
          <AccountSettingsSecurity v-if="tab === 'security'" />

          <AccountSettingsAccount
            v-else-if="tab === 'account'"
            :email="user?.email ?? ''"
            @delete-account="deleteAccountModal.open()"
          />

          <AccountSettingsGeneral v-else-if="tab === 'general'" />

          <AccountSettingsAppearance v-else-if="tab === 'appearance'" />

          <AccountSettingsNotifications
            v-else-if="isNativeApp && tab === 'notifications'"
          />

          <AccountSettingsHome v-else-if="tab === 'home'" />

          <AccountSettingsTasks v-else-if="tab === 'tasks'" />
        </div>
      </div>
    </template>
  </BasePaneTransition>
</template>
