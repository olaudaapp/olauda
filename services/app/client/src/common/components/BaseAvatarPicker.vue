<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAvatarChange } from '@/common/composables/useAvatarChange';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { EditIcon } from '@/common/icons';

const props = defineProps<{
  /** Its initial stands in for the picture; the placeholder for both. */
  name: string;
  picture?: string | null;
  /** What pressing it does, for screen readers. */
  label: string;
  menuTitle: string;
  /** Uploads and saves the cropped picture; rejects if it could not. */
  save: (image: Blob) => Promise<void>;
  /** Takes the picture away, once the owner has asked if need be. */
  remove: () => Promise<void> | void;
}>();

const isMenuOpen = ref(false);
const { handlers: menuTrigger } = useMenuTrigger(isMenuOpen, () => {
  isMenuOpen.value = !isMenuOpen.value;
});

const { busy, shownPicture, pictureKey, savePicture, removePicture } =
  useAvatarChange({
    picture: () => props.picture,
    save: (image) => props.save(image),
    remove: () => props.remove(),
  });
const shownKey = computed(() => pictureKey.value ?? props.name);
</script>

<template>
  <div class="relative size-24 shrink-0">
    <button
      type="button"
      class="group relative block rounded-full disabled:cursor-not-allowed"
      :aria-label="label"
      aria-haspopup="menu"
      :aria-expanded="isMenuOpen"
      :aria-busy="busy"
      :disabled="busy"
      @pointerdown="menuTrigger.pointerdown"
      @click.stop="menuTrigger.click"
    >
      <Transition
        name="fade"
        leave-active-class="absolute inset-0 fade-leave-active"
      >
        <BaseAvatar
          v-if="shownKey"
          :key="shownKey"
          :name="name"
          :picture="shownPicture"
          :size="24"
        />
        <span
          v-else
          class="flex size-24 items-center justify-center rounded-full bg-ghost-hover text-on-ghost-muted"
        >
          <slot name="placeholder"></slot>
        </span>
      </Transition>
      <!-- Opaque behind the badge, so the avatar never shows through it faded. -->
      <span
        class="absolute bottom-0 right-0 rounded-full bg-canvas ring-4 ring-canvas"
        aria-hidden="true"
      >
        <span
          class="flex p-2 rounded-full bg-action text-on-action transition-hover group-hover:bg-action-hover group-active:bg-action-hover"
        >
          <BaseSpinner v-if="busy" on="action" size="18" />
          <EditIcon v-else :size="18" />
        </span>
      </span>
    </button>

    <BaseAvatarMenu
      :open="isMenuOpen"
      :title="menuTitle"
      :has-picture="!!picture"
      :disabled="busy"
      class="left-0 mt-2 z-30 min-w-45 origin-top-left"
      @close="isMenuOpen = false"
      @choose="savePicture"
      @remove="removePicture"
    />
  </div>
</template>
