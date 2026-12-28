import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEDULE_CONFIG } from '@/modules/schedule/utils/slotTimes';
import {
  groupSetupSteps,
  nextGroupSetupStep,
  type GroupSetupFacts,
} from './groupSetup';

const newGroup: GroupSetupFacts = {
  importsPhotos: true,
  config: DEFAULT_SCHEDULE_CONFIG,
  hasLessons: false,
  isAlone: true,
};
const config = { ...DEFAULT_SCHEDULE_CONFIG, breaks: { 2: 20 } };

/** The step as "3 of 4", or null once the setup is done. */
function progressOf(changes: Partial<GroupSetupFacts>) {
  const facts = { ...newGroup, ...changes };
  const step = nextGroupSetupStep(facts);
  const steps = groupSetupSteps(facts);
  return step && `${steps.indexOf(step) + 1} of ${steps.length}: ${step}`;
}

describe('the setup of a new group', () => {
  it('goes on with the first step that is not done', () => {
    expect(progressOf({})).toBe('1 of 4: method');
    expect(progressOf({ config })).toBe('3 of 4: lessons');
    expect(progressOf({ config, hasLessons: true })).toBe('4 of 4: invite');
  });

  it('starts with the times where no photo can be imported', () => {
    expect(progressOf({ importsPhotos: false })).toBe('1 of 3: times');
    expect(progressOf({ importsPhotos: false, config })).toBe(
      '2 of 3: lessons',
    );
  });
});

describe('the setup of a group with members', () => {
  it('is only about the schedule', () => {
    expect(progressOf({ isAlone: false })).toBe('1 of 3: method');
    expect(progressOf({ isAlone: false, hasLessons: true })).toBeNull();
  });
});
