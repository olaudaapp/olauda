<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { DeleteIcon, LinkIcon, MoreIcon } from '@/common/icons';

defineProps<{
  title: string;
  otherLinks: number;
  deletable: boolean;
}>();
const emit = defineEmits<{ showOtherLinks: []; delete: [] }>();

const { t } = useI18n();
const isMobile = useIsMobileViewport();
const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({ placement: 'bottom-end' });
const { handlers } = useMenuTrigger(isOpen, toggle);

function showOtherLinks() {
  close();
  emit('showOtherLinks');
}

function remove() {
  close();
  emit('delete');
}
</script>

<template>
  <div ref="triggerRef" class="shrink-0">
    <BaseButton
      :icon="MoreIcon"
      :aria-label="t('common.actions.more')"
      :aria-expanded="isOpen"
      aria-haspopup="menu"
      v-on="handlers"
    />
    <Teleport to="body" :disabled="isMobile">
      <BaseMenu
        ref="menuComponentRef"
        :open="isOpen"
        :title="title"
        :style="menuStyles"
        @close="close"
      >
        <BaseMenuButton
          v-if="otherLinks"
          :icon="LinkIcon"
          @click="showOtherLinks"
        >
          {{ t('groups.invites.active.title') }}
          <template #value>{{ otherLinks }}</template>
        </BaseMenuButton>
        <BaseMenuButton
          v-if="deletable"
          :icon="DeleteIcon"
          danger
          @click="remove"
        >
          {{ t('groups.actions.delete_link') }}
        </BaseMenuButton>
      </BaseMenu>
    </Teleport>
  </div>
</template>
