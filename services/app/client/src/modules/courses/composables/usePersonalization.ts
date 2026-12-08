import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { invalidatePersonalizedViews } from '@/modules/courses/utils/personalization';

const mutationKey = ['courses', 'personalization'] as const;

interface PersonalizationChange {
  groupId: string;
  personalized: boolean;
}

/** Whether a group's views show only the member's own courses. */
export function usePersonalization() {
  const { t } = useI18n();
  const toast = useToast();
  const { findGroup, setPersonalized } = useGroups();
  const queryClient = useQueryClient();

  /** Views loaded meanwhile would still be filtered by the old setting. */
  const pendingSaves = useIsMutating({ mutationKey });
  const saving = computed(() => pendingSaves.value > 0);

  const save = useMutation({
    mutationKey,
    mutationFn: ({ groupId, personalized }: PersonalizationChange) =>
      unwrap(
        api.PATCH('/groups/{group_id}/me/personalization', {
          params: { path: { group_id: groupId } },
          body: { personalized },
        }),
      ),
    onMutate: ({ groupId, personalized }) => {
      const previous = findGroup(groupId)?.personalized;
      setPersonalized(groupId, personalized);
      return { previous };
    },
    onError: (err, { groupId }, context) => {
      if (context?.previous !== undefined) {
        setPersonalized(groupId, context.previous);
      }
      toast.error(apiErrorMessage(err, t('account.errors.save_setting')));
    },
    onSuccess: (_, { groupId }) =>
      invalidatePersonalizedViews(queryClient, groupId),
  });

  /** Resolves to the saved setting, or `null` when nothing was saved. */
  async function setPersonalization(
    groupId: string,
    value: boolean,
  ): Promise<boolean | null> {
    if (saving.value || !findGroup(groupId)) return null;
    try {
      await save.mutateAsync({ groupId, personalized: value });
      return value;
    } catch {
      return null;
    }
  }

  return { saving, setPersonalization };
}
