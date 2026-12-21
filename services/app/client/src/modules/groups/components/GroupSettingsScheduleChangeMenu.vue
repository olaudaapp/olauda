<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Ellipsis, Pencil, Trash2 } from '@lucide/vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useIsMobileViewport } from '@/common/composables/useViewport';

defineProps<{ title: string; editable: boolean }>();
const emit = defineEmits<{ edit: []; delete: [] }>();
const { t } = useI18n();
const isMobile = useIsMobileViewport();
const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({ placement: 'bottom-end' });
const { handlers } = useMenuTrigger(isOpen, toggle);

function edit() {
  close();
  emit('edit');
}

function remove() {
  close();
  emit('delete');
}
</script>

<template>
  <div ref="triggerRef" class="shrink-0">
    <BaseButton
      :icon="Ellipsis"
      :aria-label="t('common.actions.more')"
      :aria-expanded="isOpen"
      aria-haspopup="menu"
      surface
      v-on="handlers"
    />
    <Teleport to="body" :disabled="isMobile">
      <BaseMenu
        ref="menuComponentRef"
        :open="isOpen"
        :title="title"
        :class="!isMobile ? 'fixed! min-w-45' : ''"
        :style="!isMobile ? menuStyles : undefined"
        @close="close"
      >
        <BaseMenuButton v-if="editable" :icon="Pencil" @click="edit">
          {{ t('schedule.actions.edit_change') }}
        </BaseMenuButton>
        <BaseMenuButton :icon="Trash2" danger @click="remove">
          {{ t('common.actions.delete') }}
        </BaseMenuButton>
      </BaseMenu>
    </Teleport>
  </div>
</template>
