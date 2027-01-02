<script setup lang="ts">
import { ref } from 'vue';
import {
  HelpIcon,
  SettingsIcon,
  SignOutIcon,
  SuperadminIcon,
} from '@/common/icons';
import type { MenuRef } from '@/common/types';
import AccountMenuTheme from './AccountMenuTheme.vue';
import AccountMenuLocale from './AccountMenuLocale.vue';
import { languageFollowsDevice } from '@/i18n';
import { useI18n } from 'vue-i18n';
import { useAccountMenu } from '@/modules/account/composables/useAccountMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import type { UserData } from '@/modules/account/stores/useUserStore';
import { BESIDE_SIDEBAR_OFFSET } from '@/shell/utils/sidebarOffset';

const { t } = useI18n();

withDefaults(
  defineProps<{
    email: string;
    userData: UserData | null;
    /** Only the picture, for the header; the sidebar's row names the account. */
    iconOnly?: boolean;
    tooltipPlacement?: 'top' | 'bottom' | 'left' | 'right';
  }>(),
  {
    tooltipPlacement: 'right',
  },
);

const emit = defineEmits<{
  (e: 'logout'): void;
}>();

const root = ref<HTMLElement | null>(null);
const popupInner = ref<HTMLElement | null>(null);
type AccountBaseMenu = MenuRef & { startClose: () => void };
const baseMenuRef = ref<AccountBaseMenu | null>(null);

function bindMenu(el: unknown) {
  const menu = el as AccountBaseMenu | null;
  baseMenuRef.value = menu;
  popupInner.value = menu?.menuEl ?? null;
}

const { open, popupStyle, handleLogout, openPage, openHelp, toggle, cancel } =
  useAccountMenu(emit, {
    root,
    popupInner,
    baseMenu: baseMenuRef,
  });

const { handlers: menuTrigger } = useMenuTrigger(open, toggle);
</script>

<template>
  <div ref="root" class="relative flex">
    <BaseTooltip
      :content="email"
      :placement="tooltipPlacement"
      :offset="iconOnly ? undefined : BESIDE_SIDEBAR_OFFSET"
      class="flex w-full"
    >
      <button
        type="button"
        :aria-label="iconOnly ? t('account.menu.label') : undefined"
        aria-haspopup="menu"
        :aria-expanded="open"
        class="relative flex items-center rounded-full w-full bg-transparent hover-fill text-left"
        :class="iconOnly ? 'touch-target p-1' : 'overflow-hidden p-1.5'"
        v-on="menuTrigger"
      >
        <BaseAvatar
          :name="userData?.username || email"
          :picture="userData?.avatarUrl"
          :person-id="userData?.id"
          :title="t('account.menu.label')"
          :size="iconOnly ? 8 : 7"
        />

        <span
          v-if="!iconOnly"
          class="sidebar-label ml-2 w-48 shrink-0 truncate text-sm font-medium text-on-ghost"
          >{{ userData?.username || email }}</span
        >
      </button>
    </BaseTooltip>

    <!-- The sidebar would cut off a menu inside it. -->
    <Teleport to="body">
      <BaseMenu
        :ref="bindMenu"
        :open="open"
        :title="email"
        class="fixed pointer-events-auto min-w-80"
        :style="popupStyle"
        role="menu"
        :aria-label="t('account.menu.label')"
        @click.stop
        @cancel="cancel"
      >
        <!-- Desktop only: the sheet shows the email as BaseMenu's sticky title. -->
        <div
          class="hidden md:flex px-3 py-1.5 font-semibold text-sm text-on-ghost truncate"
          :title="email"
        >
          {{ email }}
        </div>

        <BaseMenuDivider class="hidden md:block" />

        <BaseMenuButton
          :icon="SettingsIcon"
          @click="openPage('account-settings')"
        >
          {{ t('account.settings.title') }}
        </BaseMenuButton>

        <!-- The sidebar has a row of its own for it. -->
        <BaseMenuButton
          v-if="iconOnly && userData?.role === 'superadmin'"
          :icon="SuperadminIcon"
          @click="openPage('admin-overview')"
        >
          {{ t('groups.roles.superadmin') }}
        </BaseMenuButton>

        <BaseMenuButton :icon="HelpIcon" @click="openHelp">
          {{ t('shell.help') }}
        </BaseMenuButton>

        <BaseMenuDivider />

        <AccountMenuTheme />

        <AccountMenuLocale v-if="!languageFollowsDevice" />

        <BaseMenuDivider />

        <BaseMenuButton :icon="SignOutIcon" @click="handleLogout">
          {{ t('auth.actions.sign_out') }}
        </BaseMenuButton>
      </BaseMenu>
    </Teleport>
  </div>
</template>
