<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Ellipsis, Link2, Trash2 } from '@lucide/vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useIsMobileViewport } from '@/common/composables/useViewport';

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
      type="button"
      :icon="Ellipsis"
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
        :class="!isMobile ? 'fixed! min-w-45' : ''"
        :style="!isMobile ? menuStyles : undefined"
        @close="close"
      >
        <BaseMenuButton v-if="otherLinks" :icon="Link2" @click="showOtherLinks">
          {{ t('groups.invites.active.title') }}
          <template #value>{{ otherLinks }}</template>
        </BaseMenuButton>
        <BaseMenuButton v-if="deletable" :icon="Trash2" danger @click="remove">
          {{ t('groups.actions.delete_link') }}
        </BaseMenuButton>
      </BaseMenu>
    </Teleport>
  </div>
</template>
