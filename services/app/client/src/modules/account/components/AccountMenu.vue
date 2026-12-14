<script setup lang="ts">
import { ref } from 'vue';
import type { MenuRef } from '@/common/types';
import { LogOut, Settings } from '@lucide/vue';
import AccountMenuTheme from './AccountMenuTheme.vue';
import AccountMenuLocale from './AccountMenuLocale.vue';
import { languageFollowsDevice } from '@/i18n';
import { useI18n } from 'vue-i18n';
import { useAccountMenu } from '@/modules/account/composables/useAccountMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import type { UserData } from '@/modules/account/stores/useUserStore';

const { t } = useI18n();

withDefaults(
  defineProps<{
    email: string;
    userData: UserData | null;
    expanded?: boolean;
    iconOnly?: boolean;
    tooltipPlacement?: 'top' | 'bottom' | 'left' | 'right';
  }>(),
  {
    expanded: true,
    iconOnly: false,
    tooltipPlacement: 'right',
  },
);

const emit = defineEmits<{
  (e: 'logout'): void;
}>();

const root = ref<HTMLElement | null>(null);
const popupInner = ref<HTMLElement | null>(null);
const firstMenuBtnRef = ref<{ focus: () => void } | null>(null);
type AccountBaseMenu = MenuRef & { startClose: () => void };
const baseMenuRef = ref<AccountBaseMenu | null>(null);

function bindMenu(el: unknown) {
  const menu = el as AccountBaseMenu | null;
  baseMenuRef.value = menu;
  popupInner.value = menu?.menuEl ?? null;
}

const { open, popupStyle, handleLogout, openAccountSettings, toggle, cancel } =
  useAccountMenu(emit, {
    root,
    popupInner,
    firstMenuBtnRef,
    baseMenu: baseMenuRef,
  });

const { handlers: menuTrigger } = useMenuTrigger(
  open,
  (event) => void toggle(event),
);
</script>

<template>
  <div ref="root" class="relative flex">
    <BaseTooltip :content="email" :placement="tooltipPlacement" class="w-full">
      <button
        type="button"
        class="relative flex items-center p-1 rounded-full w-full bg-transparent hover:bg-ghost-hover active:bg-ghost-hover transition-hover cursor-pointer text-left touch-target after:min-w-12 after:min-h-12 press:scale-98"
        v-on="menuTrigger"
      >
        <BaseAvatar
          :name="email"
          :aria-expanded="open"
          :title="t('account.menu.label')"
          :size="8"
          @keydown.enter="toggle"
          @keydown.space.prevent="toggle"
        />

        <span
          v-if="!iconOnly"
          class="sidebar-fade flex flex-col gap-1 min-w-0 max-w-44 ml-2"
          :class="expanded ? 'opacity-100' : 'opacity-0 blur-xs'"
        >
          <span class="text-sm/4 font-medium text-on-ghost truncate">{{
            email
          }}</span>
          <span
            v-if="userData?.username"
            class="text-xs/3 font-normal text-on-ghost-muted truncate"
            >{{ userData.username }}</span
          >
        </span>
      </button>
    </BaseTooltip>

    <!-- The sidebar's backdrop filter and overflow would clip a fixed menu
         inside it. -->
    <Teleport to="body">
      <BaseMenu
        :ref="bindMenu"
        :open="open"
        :title="email"
        class="fixed pointer-events-auto origin-top-left min-w-80"
        :style="popupStyle"
        role="menu"
        :aria-label="t('account.menu.label')"
        @click.stop
        @cancel="cancel"
      >
        <!-- Desktop only: the sheet shows the email as BaseMenu's sticky title. -->
        <div
          class="hidden md:flex px-3 py-1.5 font-semibold text-sm text-on-ghost overflow-hidden text-ellipsis whitespace-nowrap"
          :title="email"
        >
          {{ email }}
        </div>

        <BaseMenuDivider class="hidden md:block" />

        <BaseMenuButton
          ref="firstMenuBtnRef"
          :icon="Settings"
          @click="openAccountSettings"
        >
          {{ t('account.settings.title') }}
        </BaseMenuButton>

        <BaseMenuDivider />

        <AccountMenuTheme />

        <AccountMenuLocale v-if="!languageFollowsDevice" />

        <BaseMenuDivider />

        <BaseMenuButton :icon="LogOut" @click="handleLogout">
          {{ t('auth.actions.sign_out') }}
        </BaseMenuButton>
      </BaseMenu>
    </Teleport>
  </div>
</template>
