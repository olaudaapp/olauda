import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { savePreferences } from '@/modules/account/composables/usePreferences';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

/**
 * Whether Google Gemini may process what the member adds to a group, kept
 * with the account. The API refuses uploads and the features Gemini performs
 * without it, and skips the checks it runs on tasks; the app asks when such a
 * request is refused (`@/api/aiConsent`), and the account settings change it.
 */
export function useAiProcessing() {
  const { t } = useI18n();
  const toast = useToast();
  const userStore = useUserStore();
  const confirmModal = useConfirmModal();

  const allowed = computed(
    () => userStore.user?.preferences.aiProcessing === true,
  );
  const saving = ref(false);

  /** Saves the choice; the API reads it with the next request. */
  async function setAllowed(value: boolean): Promise<boolean> {
    saving.value = true;
    try {
      const preferences = await savePreferences({ aiProcessing: value });
      userStore.updateUser({ preferences });
      return true;
    } catch {
      toast.error(t('account.errors.save_setting'));
      return false;
    } finally {
      saving.value = false;
    }
  }

  // Several files uploaded at once share one question.
  let asking: Promise<boolean> | null = null;

  async function ask(): Promise<boolean> {
    const confirmed = await confirmModal.ask({
      title: t('account.confirm_allow_ai_processing.title'),
      content: t('account.confirm_allow_ai_processing.description'),
      submitText: t('common.actions.allow'),
    });
    return confirmed && (await setAllowed(true));
  }

  /** Asks for the permission; resolves `true` once it is saved. */
  function confirmAiProcessing(): Promise<boolean> {
    asking ??= ask().finally(() => {
      asking = null;
    });
    return asking;
  }

  return { allowed, saving, setAllowed, confirmAiProcessing };
}
