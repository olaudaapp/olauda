import type { ScheduleConfig } from '@/modules/schedule/types';
import { sameTimes } from '@/modules/schedule/utils/breaks';
import { DEFAULT_SCHEDULE_CONFIG } from '@/modules/schedule/utils/slotTimes';

/** The steps of setting up a group: its schedule, then everyone else. */
export type GroupSetupStep = 'method' | 'times' | 'lessons' | 'invite';

export interface GroupSetupFacts {
  /** Whether a schedule can be imported from a photo. */
  importsPhotos: boolean;
  /** The group's times, or the default ones until someone sets them. */
  config: ScheduleConfig;
  hasLessons: boolean;
  /** Whether nobody but the owner is in the group yet. */
  isAlone: boolean;
}

/** Without a photo to import, there is no method to choose. */
export function groupSetupSteps({
  importsPhotos,
  isAlone,
}: Pick<GroupSetupFacts, 'importsPhotos' | 'isAlone'>): GroupSetupStep[] {
  const steps: GroupSetupStep[] = ['times', 'lessons'];
  if (importsPhotos) steps.unshift('method');
  if (isAlone) steps.push('invite');
  return steps;
}

/** The step the setup goes on with; null once there is nothing left to do. */
export function nextGroupSetupStep({
  importsPhotos,
  config,
  hasLessons,
  isAlone,
}: GroupSetupFacts): GroupSetupStep | null {
  if (hasLessons) return isAlone ? 'invite' : null;
  // No school goes without breaks, so times other than the default ones, which
  // have none, were set by someone.
  if (!sameTimes(config, DEFAULT_SCHEDULE_CONFIG)) return 'lessons';
  return importsPhotos ? 'method' : 'times';
}
