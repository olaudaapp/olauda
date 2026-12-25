<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Pencil, UsersRound } from '@lucide/vue';
import type { GroupAvatarUpload } from '@/api/files';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import GroupAvatarMenu from './GroupAvatarMenu.vue';

defineProps<{
  /** Its initial stands in for a picture; empty while a new group has no name. */
  name: string;
  picture?: string | null;
  /** Missing while the group is still being created. */
  groupId?: string;
  /** Takes the uploaded picture; the picker stays busy until it is done. */
  save: (upload: GroupAvatarUpload) => Promise<void> | void;
}>();

const emit = defineEmits<{ remove: [] }>();

const busy = defineModel<boolean>('busy', { default: false });

const { t } = useI18n();

const isMenuOpen = ref(false);
const { handlers: menuTrigger } = useMenuTrigger(isMenuOpen, () => {
  isMenuOpen.value = !isMenuOpen.value;
});
</script>

<template>
  <div class="relative size-24 shrink-0">
    <button
      type="button"
      class="group relative block rounded-full cursor-pointer disabled:cursor-not-allowed"
      :aria-label="t('groups.actions.change_picture')"
      aria-haspopup="menu"
      :aria-expanded="isMenuOpen"
      :disabled="busy"
      @pointerdown="menuTrigger.pointerdown"
      @click.stop="menuTrigger.click"
    >
      <Transition
        enter-active-class="transition-opacity duration-200 ease-out"
        enter-from-class="opacity-0"
        leave-active-class="absolute inset-0 transition-opacity duration-200 ease-out"
        leave-to-class="opacity-0"
      >
        <BaseAvatar
          v-if="picture || name"
          :key="picture ?? name"
          :name="name"
          :picture="picture"
          :size="24"
        />
        <span
          v-else
          class="flex size-24 items-center justify-center rounded-full bg-ghost-hover text-on-ghost-muted"
        >
          <UsersRound :size="40" :stroke-width="1.5" aria-hidden="true" />
        </span>
      </Transition>
      <!-- Opaque behind the badge, so the avatar never shows through it faded. -->
      <span
        class="absolute bottom-0 right-0 rounded-full bg-canvas ring-4 ring-canvas"
        aria-hidden="true"
      >
        <span
          class="flex p-2 rounded-full bg-action text-on-action transition-hover group-hover:bg-action-hover group-active:bg-action-hover group-disabled:opacity-50"
        >
          <Pencil :size="18" />
        </span>
      </span>
    </button>

    <div
      v-if="busy"
      class="absolute inset-0 bg-zinc-950/70 rounded-full flex items-center justify-center z-20"
    >
      <BaseSpinner />
    </div>

    <GroupAvatarMenu
      v-model:busy="busy"
      :open="isMenuOpen"
      :group-id="groupId"
      :has-picture="!!picture"
      :save="save"
      class="left-0 mt-2 z-30 min-w-45 origin-top-left"
      @close="isMenuOpen = false"
      @remove="emit('remove')"
    />
  </div>
</template>
