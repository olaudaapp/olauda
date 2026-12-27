<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronDown } from '@lucide/vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import GroupMenuActions from '@/modules/groups/components/GroupMenuActions.vue';
import GroupMenuGroups from '@/modules/groups/components/GroupMenuGroups.vue';
import type { UserGroup } from '@/modules/groups/composables/useGroups';
import { BESIDE_SIDEBAR_OFFSET } from '@/shell/utils/sidebarOffset';

const props = defineProps<{
  group: UserGroup;
  expanded: boolean;
  /** The group pages the sidebar leads to, which switching groups stays on. */
  tabs: readonly string[];
}>();

const route = useRoute();
const router = useRouter();

const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({
    placement: computed(() =>
      props.expanded ? 'bottom-start' : 'right-start',
    ),
    offset: ({ placement }) =>
      placement.startsWith('bottom') ? 4 : BESIDE_SIDEBAR_OFFSET,
  });
const { handlers: menuTrigger } = useMenuTrigger(isOpen, toggle);

watch(() => route.fullPath, close);

function openGroup(groupId: string) {
  close();
  const current = String(route.meta.navItem ?? route.name);
  const name = props.tabs.includes(current) ? current : 'group-home';
  void router.push({ name, params: { groupId } });
}

function openAllGroups() {
  close();
  void router.push({ name: 'groups' });
}

defineExpose({ trigger: triggerRef });
</script>

<template>
  <BaseTooltip
    :content="group.name"
    placement="right"
    :offset="BESIDE_SIDEBAR_OFFSET"
    :disabled="expanded || isOpen"
    class="flex w-fit"
  >
    <button
      ref="triggerRef"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      class="sidebar-group flex h-10 cursor-pointer overflow-hidden rounded-full text-left text-on-ghost transition-hover hover:bg-ghost-hover press:bg-ghost-press"
      v-on="menuTrigger"
    >
      <span class="swap-stack shrink-0">
        <Transition name="swap-wheel-down">
          <span
            :key="group.id"
            class="flex h-10 w-max max-w-48 items-center p-1.5 pr-3"
          >
            <BaseAvatar
              :name="group.name"
              :picture="group.avatarUrl"
              :size="7"
              aria-hidden="true"
            />
            <span
              class="sidebar-label ml-2 min-w-0 truncate font-display text-base/5 font-bold tracking-tight"
              >{{ group.name }}</span
            >
            <ChevronDown
              :size="16"
              aria-hidden="true"
              class="sidebar-label ml-1.5 shrink-0 text-on-ghost-muted transition-[rotate] duration-250 ease-(--ease-settle)"
              :class="{ 'rotate-180': isOpen }"
            />
          </span>
        </Transition>
      </span>
    </button>
  </BaseTooltip>

  <!-- The sidebar cuts off what is wider than it. -->
  <Teleport to="body">
    <BaseMenu
      ref="menuComponentRef"
      :open="isOpen"
      :title="group.name"
      class="fixed! min-w-60 max-w-80"
      :class="{ 'min-w-80!': group.courseSetup === 'done' }"
      :style="menuStyles"
      @close="close"
    >
      <GroupMenuGroups
        :group="group"
        @open="openGroup"
        @show-all="openAllGroups"
      />
      <GroupMenuActions :group="group" @chosen="close" />
    </BaseMenu>
  </Teleport>
</template>
