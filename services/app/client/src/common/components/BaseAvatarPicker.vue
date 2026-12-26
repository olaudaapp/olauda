<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Pencil } from '@lucide/vue';
import { apiErrorMessage } from '@/api/errors';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useToast } from '@/common/composables/useToast';

const props = defineProps<{
  /** Its initial stands in for a picture; the placeholder for both. */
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

const { t } = useI18n();
const toast = useToast();

const isMenuOpen = ref(false);
const { handlers: menuTrigger } = useMenuTrigger(isMenuOpen, () => {
  isMenuOpen.value = !isMenuOpen.value;
});

const busy = ref(false);
/** The new picture while it uploads, straight from the crop. */
const preview = ref<string | null>(null);

// Only a newly chosen picture fades in. The saved one takes its preview's place
// unnoticed.
const choices = ref(0);
const shownPicture = computed(() => preview.value ?? props.picture);
const shownKey = computed(() =>
  shownPicture.value ? `picture-${choices.value}` : props.name,
);

/** Resolves once the browser can show `url`, or never will. */
async function whenLoaded(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode().catch(() => undefined);
}

async function savePicture(cropped: Blob) {
  busy.value = true;
  choices.value += 1;
  const url = URL.createObjectURL(cropped);
  preview.value = url;
  try {
    await props.save(cropped);
    await nextTick();
    // The preview stays until what it stands for is there, so nothing blinks.
    if (props.picture) await whenLoaded(props.picture);
  } catch (error) {
    toast.error(apiErrorMessage(error, t('common.errors.upload_picture')));
  } finally {
    preview.value = null;
    URL.revokeObjectURL(url);
    busy.value = false;
  }
}

async function removePicture() {
  busy.value = true;
  try {
    await props.remove();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="relative size-24 shrink-0">
    <button
      type="button"
      class="group relative block rounded-full cursor-pointer disabled:cursor-not-allowed"
      :aria-label="label"
      aria-haspopup="menu"
      :aria-expanded="isMenuOpen"
      :aria-busy="busy"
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
          <Pencil v-else :size="18" />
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
