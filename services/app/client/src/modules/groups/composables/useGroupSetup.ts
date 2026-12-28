import { computed } from 'vue';
import {
  groupSetupSteps,
  nextGroupSetupStep,
  type GroupSetupFacts,
} from '@/modules/groups/utils/groupSetup';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';
import { useAloneInGroup } from './useAloneInGroup';
import { useGroups } from './useGroups';

/** How far setting up the group got, for a member who may go on with it. */
export function useGroupSetup(groupId: string, hasLessons: () => boolean) {
  const { findGroup, usesAiProcessing } = useGroups();
  const { isAlone, checkingAlone } = useAloneInGroup(groupId);

  const facts = computed<GroupSetupFacts>(() => ({
    // Google Gemini reads the photo.
    importsPhotos: usesAiProcessing(groupId),
    config: scheduleConfigOrDefault(findGroup(groupId)?.scheduleConfig),
    hasLessons: hasLessons(),
    isAlone: isAlone.value,
  }));

  return {
    isAlone,
    checkingAlone,
    steps: computed(() => groupSetupSteps(facts.value)),
    nextStep: computed(() =>
      findGroup(groupId)?.effectivePermissions.includes('edit_schedule')
        ? nextGroupSetupStep(facts.value)
        : null,
    ),
  };
}
