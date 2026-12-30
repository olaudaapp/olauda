import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import api, { unwrap } from '@/api/client';
import { useI18n } from 'vue-i18n';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import { useToast } from '@/common/composables/useToast';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';

export function useDeleteAccount(emit: {
  (e: 'cancel'): void;
  (e: 'deleted'): void;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const understoodChecked = ref(false);
  const submitting = ref(false);
  const errorMsg = ref('');

  const { user } = storeToRefs(useUserStore());
  const { userGroups } = useGroups();
  /** Each has to go to someone else or be deleted before the account can be. */
  const ownedGroups = computed(() =>
    userGroups.value.filter(({ ownerId }) => ownerId === user.value?.id),
  );

  async function confirmDelete() {
    submitting.value = true;
    errorMsg.value = '';
    try {
      await unwrap(api.DELETE('/auth/me'));
      toast(t('account.success.delete'));
      emit('deleted');
    } catch (e: unknown) {
      errorMsg.value = authErrorMessage(e, t('account.errors.delete'));
    } finally {
      submitting.value = false;
    }
  }

  return {
    ownedGroups,
    understoodChecked,
    submitting,
    errorMsg,
    confirmDelete,
  };
}
