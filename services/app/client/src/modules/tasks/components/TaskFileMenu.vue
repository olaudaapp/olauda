<script setup lang="ts">
import { ref, computed } from 'vue';
import type { MenuRef } from '@/common/types';
import { Info, Upload, Trash2 } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useFloating, offset, flip, shift, autoUpdate } from '@floating-ui/vue';

const { t } = useI18n();

const props = defineProps<{
  visible?: boolean;
  x: number;
  y: number;
  canUpload: boolean;
  canDelete: boolean;
}>();

const emit = defineEmits(['cancel', 'upload', 'info', 'delete']);

const menuRef = ref<HTMLElement | null>(null);
function bindMenu(el: unknown) {
  menuRef.value = (el as MenuRef | null)?.menuEl ?? null;
}

const virtualElement = computed(() => {
  const x = props.x;
  const y = props.y;
  return {
    getBoundingClientRect() {
      return {
        width: 0,
        height: 0,
        x,
        y,
        top: y,
        left: x,
        right: x,
        bottom: y,
      };
    },
  };
});

const { floatingStyles, isPositioned } = useFloating(virtualElement, menuRef, {
  strategy: 'fixed',
  placement: 'bottom-start',
  whileElementsMounted: autoUpdate,
  transform: false,
  middleware: [offset(4), flip(), shift({ padding: 8 })],
});

const contextMenuStyles = computed(() => ({
  ...floatingStyles.value,
  opacity: isPositioned.value ? undefined : 0,
}));
</script>

<template>
  <Teleport to="body">
    <!-- Above the file viewer, which opens this same menu from its own
         button. On a phone that menu is a sheet, which has its own backdrop to
         lift along, so it takes the elevation as a prop. -->
    <BaseMenu
      :ref="bindMenu"
      :open="visible"
      elevated
      class="fixed! z-(--z-over-viewer)! min-w-45"
      :style="contextMenuStyles"
      @close="emit('cancel')"
    >
      <BaseMenuButton v-if="canUpload" :icon="Upload" @click="emit('upload')">
        {{ t('tasks.actions.add_files') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="canUpload" />

      <BaseMenuButton :icon="Info" @click="emit('info')">
        {{ t('tasks.actions.info') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="canDelete" />

      <BaseMenuButton
        v-if="canDelete"
        danger
        :icon="Trash2"
        @click="emit('delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
