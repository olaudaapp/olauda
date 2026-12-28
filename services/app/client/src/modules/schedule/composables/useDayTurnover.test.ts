import { afterEach, beforeEach, expect, it } from 'vitest';
import { effectScope, nextTick, ref, type EffectScope } from 'vue';
import { useDayTurnover } from './useDayTurnover';

let scope: EffectScope;

beforeEach(() => {
  scope = effectScope();
});

afterEach(() => scope.stop());

/** A schedule opened on Monday morning, on page 0. */
function openOnMonday() {
  const selectedPage = ref(0);
  const defaultPage = ref(0);
  const today = ref('2027-01-11');
  scope.run(() =>
    useDayTurnover({ selectedPage, defaultPage, today }, () => {
      selectedPage.value = defaultPage.value;
    }),
  );
  return { selectedPage, defaultPage, today };
}

it('shows the new day when the phone comes back the next morning', async () => {
  const { selectedPage, defaultPage, today } = openOnMonday();
  today.value = '2027-01-12';
  defaultPage.value = 1;
  await nextTick();
  expect(selectedPage.value).toBe(1);

  // And again the day after, without anyone having picked a day.
  today.value = '2027-01-13';
  defaultPage.value = 2;
  await nextTick();
  expect(selectedPage.value).toBe(2);
});

it('stays on the day while it lasts, and still moves on overnight', async () => {
  const { selectedPage, defaultPage, today } = openOnMonday();
  // Monday's lessons are over, so opening the schedule now would show Tuesday.
  defaultPage.value = 1;
  await nextTick();
  expect(selectedPage.value).toBe(0);

  today.value = '2027-01-12';
  await nextTick();
  expect(selectedPage.value).toBe(1);
});

it('keeps a day that was picked', async () => {
  const { selectedPage, defaultPage, today } = openOnMonday();
  selectedPage.value = 3;
  await nextTick();
  today.value = '2027-01-12';
  defaultPage.value = 1;
  await nextTick();
  expect(selectedPage.value).toBe(3);
});
