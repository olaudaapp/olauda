import { computed, nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { toastError } from '@/api/toastError';

interface AvatarChangeOptions {
  /** The saved picture. */
  picture: () => string | null | undefined;
  /** Uploads and saves the cropped picture; rejects if it could not. */
  save: (image: Blob) => Promise<void>;
  /** Takes the picture away, once the owner has asked if need be. */
  remove: () => Promise<void> | void;
  /** What shows in place of a picture that was taken away, if it is one too. */
  standIn?: () => string | undefined;
}

/** Resolves once the browser can show `url`, or never will. */
async function whenLoaded(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode().catch(() => undefined);
}

/** Changing a picture shows the new one at once, straight from the crop. */
export function useAvatarChange({
  picture,
  save,
  remove,
  standIn,
}: AvatarChangeOptions) {
  const { t } = useI18n();

  /** While it is saved, and while the owner is asked about taking it away. */
  const busy = ref(false);
  /** The new picture while it uploads. */
  const preview = ref<string | null>(null);
  const saving = computed(() => preview.value !== null);
  const shownPicture = computed(() => preview.value ?? picture());

  // Only a newly chosen picture fades in. The saved one takes its preview's
  // place unnoticed.
  const choices = ref(0);
  /** Changes when another picture should fade in; null without one. */
  const pictureKey = computed(() =>
    shownPicture.value ? `picture-${choices.value}` : null,
  );

  async function savePicture(cropped: Blob) {
    busy.value = true;
    choices.value += 1;
    const url = URL.createObjectURL(cropped);
    preview.value = url;
    try {
      await save(cropped);
      await nextTick();
      // The preview stays until what it stands for is there, so nothing blinks.
      const saved = picture();
      if (saved) await whenLoaded(saved);
    } catch (error) {
      toastError(error, t('common.errors.upload_picture'));
    } finally {
      preview.value = null;
      URL.revokeObjectURL(url);
      busy.value = false;
    }
  }

  async function removePicture() {
    busy.value = true;
    // Loads while the owner is asked, so that it does not fade in empty.
    const next = standIn?.();
    if (next) void whenLoaded(next);
    try {
      await remove();
    } finally {
      busy.value = false;
    }
  }

  return {
    busy,
    saving,
    shownPicture,
    pictureKey,
    savePicture,
    removePicture,
  };
}
