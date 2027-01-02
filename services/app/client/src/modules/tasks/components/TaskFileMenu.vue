<script setup lang="ts">
import { ref, computed } from 'vue';
import { DeleteIcon, FilesIcon, InfoIcon, ReportIcon } from '@/common/icons';
import type { MenuRef } from '@/common/types';
import { useI18n } from 'vue-i18n';
import { useMenuPosition } from '@/common/composables/useMenuPosition';

const { t } = useI18n();

const props = defineProps<{
  visible?: boolean;
  x: number;
  y: number;
  canUpload: boolean;
  canReport: boolean;
  canDelete: boolean;
}>();

const emit = defineEmits(['cancel', 'upload', 'info', 'report', 'delete']);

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

const contextMenuStyles = useMenuPosition(virtualElement, menuRef);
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
      class="fixed! z-over-viewer! min-w-45"
      :style="contextMenuStyles"
      @close="emit('cancel')"
    >
      <BaseMenuButton
        v-if="canUpload"
        :icon="FilesIcon"
        @click="emit('upload')"
      >
        {{ t('tasks.actions.add_files') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="canUpload" />

      <BaseMenuButton :icon="InfoIcon" @click="emit('info')">
        {{ t('tasks.actions.info') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="canReport || canDelete" />

      <BaseMenuButton
        v-if="canReport"
        :icon="ReportIcon"
        @click="emit('report')"
      >
        {{ t('tasks.actions.report') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canDelete"
        danger
        :icon="DeleteIcon"
        @click="emit('delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
