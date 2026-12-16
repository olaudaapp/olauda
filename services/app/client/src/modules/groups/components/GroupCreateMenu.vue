<script setup lang="ts">
import { computed, useId, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { Plus } from '@lucide/vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import {
  useIsMobileViewport,
  useIsSidebarViewport,
} from '@/common/composables/useViewport';
import {
  useGroupCreateActions,
  type GroupCreateAction,
} from '@/modules/groups/composables/useGroupCreateActions';
import AppPageActions from '@/shell/components/AppPageActions.vue';
import AppSidebarButton from '@/shell/components/AppSidebarButton.vue';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';

const props = withDefaults(
  defineProps<{
    /** Targets a specific group; defaults to the current context group. */
    groupId?: string | null;
    /** Renders as a sidebar button instead of a page action. */
    sidebar?: boolean;
    expanded?: boolean;
  }>(),
  {
    groupId: undefined,
    sidebar: false,
    expanded: true,
  },
);

const { t } = useI18n();
const route = useRoute();
const isMobile = useIsMobileViewport();
const hasSidebar = useIsSidebarViewport();
const actions = useGroupCreateActions(() => props.groupId);
/** The menu the iOS app's system button opens itself. */
const nativeMenuId = useId();

const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({
    placement: computed(() =>
      props.sidebar
        ? 'right-start'
        : hasSidebar.value
          ? 'bottom-end'
          : 'top-end',
    ),
    offset: 8,
  });

function choose(action: GroupCreateAction) {
  close();
  action.run();
}

const singleAction = computed(() =>
  actions.value.length === 1 ? actions.value[0] : null,
);
const buttonLabel = computed(
  () => singleAction.value?.label ?? t('common.actions.add'),
);

const { handlers: menuTrigger } = useMenuTrigger(isOpen, toggle);

function onPointerDown(event: PointerEvent) {
  if (!singleAction.value) menuTrigger.pointerdown(event);
}

function onClick(event: MouseEvent) {
  if (singleAction.value) {
    choose(singleAction.value);
    return;
  }
  menuTrigger.click(event);
}

watch(
  () => route.fullPath,
  () => close(),
);
watch(
  () => actions.value.length,
  (count) => {
    if (count <= 1) close();
  },
);
</script>

<template>
  <div
    v-if="sidebar && actions.length > 0"
    ref="triggerRef"
    class="flex flex-col w-full"
  >
    <AppSidebarButton
      :label="buttonLabel"
      :expanded="expanded"
      :icon="Plus"
      :page="false"
      :tooltip-disabled="isOpen"
      :aria-haspopup="singleAction ? undefined : 'menu'"
      :aria-expanded="singleAction ? undefined : isOpen"
      @pointerdown="onPointerDown"
      @click="onClick"
    />
  </div>

  <AppPageActions
    v-else-if="!sidebar && actions.length > 0"
    v-slot="{ docked, size, native }"
    trailing
  >
    <BaseTooltip
      :content="buttonLabel"
      :placement="docked ? 'top' : 'bottom'"
      :disabled="isOpen"
    >
      <div ref="triggerRef" class="inline-flex">
        <BaseButton
          :variant="docked ? 'glass' : 'action'"
          :size="size"
          :aria-label="buttonLabel"
          :aria-haspopup="singleAction ? undefined : 'menu'"
          :aria-expanded="singleAction ? undefined : isOpen"
          :aria-controls="native && !singleAction ? nativeMenuId : undefined"
          :icon="Plus"
          :icon-classes="PLUS_ICON_CLASSES[size]"
          @pointerdown="onPointerDown"
          @click="onClick"
        />
      </div>
    </BaseTooltip>
    <!-- For the system button to open as its own menu, out of sight. -->
    <div v-if="native && !singleAction" :id="nativeMenuId" role="menu" hidden>
      <BaseMenuButton
        v-for="action in actions"
        :key="action.id"
        :icon="action.icon"
        :disabled="action.disabled"
        @click="choose(action)"
      >
        {{ action.label }}
      </BaseMenuButton>
    </div>
  </AppPageActions>

  <Teleport
    v-if="!singleAction && actions.length > 0"
    to="body"
    :disabled="isMobile"
  >
    <BaseMenu
      ref="menuComponentRef"
      :open="isOpen"
      :title="t('common.actions.add')"
      :class="!isMobile ? 'fixed! min-w-45' : ''"
      :style="!isMobile ? menuStyles : undefined"
      @close="close"
    >
      <BaseMenuButton
        v-for="action in actions"
        :key="action.id"
        :icon="action.icon"
        :disabled="action.disabled"
        @click="choose(action)"
      >
        {{ action.label }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
