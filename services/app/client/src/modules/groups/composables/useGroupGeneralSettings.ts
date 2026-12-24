import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { GroupTopic, UpdateGroupSettingsDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { useGroupPageId } from './useGroupPageId';
import { useSession } from '@/modules/auth/composables/useSession';
import { useGroups } from './useGroups';
import type { GroupType, HolidayRegion } from '@/modules/groups/types';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

/**
 * The group's name, picture, type, Dalton and AI processing settings, state
 * and school days, and deleting it.
 */
export function useGroupGeneralSettings() {
  const groupId = useGroupPageId();
  const { t } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { groupName: authGroupName } = useGroups();
  const { checkAuthStatus } = useSession();

  const groupName = computed(() => authGroupName.value || t('groups.group'));
  const editingGroupName = ref(false);
  const newGroupName = ref('');

  // The session's group list carries every one of these settings.
  const settingsSave = () =>
    useMutation({
      mutationFn: (patch: UpdateGroupSettingsDto) =>
        unwrap(
          api.PATCH('/groups/{group_id}/admin/settings', {
            params: { path: { group_id: groupId } },
            body: patch,
          }),
        ),
      onSuccess: (_, patch) => {
        // Turning Dalton off deletes its lessons on the server, a school day
        // turned off hides its lessons, and another state brings other
        // holidays. Tasks say whether a solution can be generated for them.
        const topics: GroupTopic[] = ['settings'];
        if (
          patch.daltonEnabled !== undefined ||
          patch.schoolDays !== undefined ||
          patch.holidayRegion !== undefined
        )
          topics.push('schedule');
        if (patch.aiProcessing !== undefined) topics.push('tasks');
        return Promise.all([
          checkAuthStatus(),
          ...topics.map((topic) =>
            queryClient.invalidateQueries({
              queryKey: groupKeys.topic(groupId, topic),
            }),
          ),
        ]);
      },
    });

  // One per setting, so each knows whether its own save is still running.
  const saves: Record<
    keyof UpdateGroupSettingsDto,
    ReturnType<typeof settingsSave>
  > = {
    name: settingsSave(),
    avatarId: settingsSave(),
    groupType: settingsSave(),
    daltonEnabled: settingsSave(),
    aiProcessing: settingsSave(),
    schoolDays: settingsSave(),
    holidayRegion: settingsSave(),
  };
  const savingGroupName = saves.name.isPending;
  const savingGroupType = saves.groupType.isPending;
  const savingDaltonEnabled = saves.daltonEnabled.isPending;
  const savingAiProcessing = saves.aiProcessing.isPending;
  const savingHolidayRegion = saves.holidayRegion.isPending;

  /** Whether the change was saved; a failure is reported with `errorText`. */
  async function saveSettings<F extends keyof UpdateGroupSettingsDto>(
    field: F,
    value: UpdateGroupSettingsDto[F],
    errorText: string,
  ): Promise<boolean> {
    try {
      await saves[field].mutateAsync({ [field]: value });
      return true;
    } catch (e) {
      toast.error(apiErrorMessage(e, errorText));
      return false;
    }
  }

  function startEditGroupName() {
    newGroupName.value = groupName.value;
    editingGroupName.value = true;
  }

  function cancelEditGroupName() {
    editingGroupName.value = false;
    newGroupName.value = '';
  }

  async function saveGroupName() {
    const name = newGroupName.value.trim();
    if (!name) return;
    if (await saveSettings('name', name, t('groups.errors.save_name'))) {
      editingGroupName.value = false;
    }
  }

  /** `avatarId` names an upload from `uploadGroupAvatar`; `null` removes the picture. */
  function saveGroupAvatar(avatarId: string | null): Promise<boolean> {
    return saveSettings(
      'avatarId',
      avatarId,
      avatarId
        ? t('groups.errors.save_picture')
        : t('groups.errors.delete_picture'),
    );
  }

  function saveGroupType(groupType: GroupType): Promise<boolean> {
    return saveSettings('groupType', groupType, t('groups.errors.save_type'));
  }

  function saveDaltonEnabled(daltonEnabled: boolean): Promise<boolean> {
    return saveSettings(
      'daltonEnabled',
      daltonEnabled,
      t('groups.errors.save_dalton'),
    );
  }

  function saveAiProcessing(aiProcessing: boolean): Promise<boolean> {
    return saveSettings(
      'aiProcessing',
      aiProcessing,
      t('groups.errors.save_ai_processing'),
    );
  }

  function saveHolidayRegion(region: HolidayRegion | null): Promise<boolean> {
    return saveSettings(
      'holidayRegion',
      region,
      t('groups.errors.save_holiday_region'),
    );
  }

  /** Rejects if the days were not saved, which is up to the caller to report. */
  const saveSchoolDays = (schoolDays: number[]) =>
    saves.schoolDays.mutateAsync({ schoolDays });

  async function deleteGroup(): Promise<boolean> {
    try {
      await unwrap(
        api.DELETE('/groups/{group_id}', {
          params: { path: { group_id: groupId } },
        }),
      );
      toast(t('groups.success.delete'));
      return true;
    } catch (e) {
      toast.error(apiErrorMessage(e, t('groups.errors.delete')));
      return false;
    }
  }

  return {
    groupName,
    editingGroupName,
    newGroupName,
    savingGroupName,
    startEditGroupName,
    cancelEditGroupName,
    saveGroupName,
    saveGroupAvatar,
    savingGroupType,
    saveGroupType,
    savingDaltonEnabled,
    saveDaltonEnabled,
    savingAiProcessing,
    saveAiProcessing,
    savingHolidayRegion,
    saveHolidayRegion,
    saveSchoolDays,
    deleteGroup,
  };
}
