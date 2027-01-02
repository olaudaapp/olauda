<script setup lang="ts">
import type { Component } from 'vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { MoreIcon } from '@/common/icons';

export interface AdminAction {
  label: string;
  icon: Component;
  /** Why it is not possible now, which also turns it off. */
  blockedBy?: string;
  danger?: boolean;
  run: () => unknown;
}

defineProps<{ actions: readonly AdminAction[]; loading?: boolean }>();

const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({ placement: 'bottom-end' });
const { handlers } = useMenuTrigger(isOpen, toggle);

function run(action: AdminAction) {
  close();
  void action.run();
}
</script>

<!-- What is rarely done about an account or a group, or cannot be undone. -->
<template>
  <div ref="triggerRef" class="shrink-0">
    <BaseButton
      surface
      :icon="MoreIcon"
      aria-label="More Actions"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      :loading="loading"
      v-on="handlers"
    />
    <Teleport to="body">
      <BaseMenu
        ref="menuComponentRef"
        :open="isOpen"
        title="More Actions"
        class="min-w-60"
        :style="menuStyles"
        @close="close"
      >
        <BaseMenuButton
          v-for="action in actions"
          :key="action.label"
          :icon="action.icon"
          :danger="action.danger && !action.blockedBy"
          :disabled="!!action.blockedBy"
          @click="run(action)"
        >
          {{ action.label }}
          <template v-if="action.blockedBy" #value>{{
            action.blockedBy
          }}</template>
        </BaseMenuButton>
      </BaseMenu>
    </Teleport>
  </div>
</template>
