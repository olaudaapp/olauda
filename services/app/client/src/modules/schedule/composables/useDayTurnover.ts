import { watch, type Ref } from 'vue';

interface OpenSchedule {
  selectedPage: Readonly<Ref<number>>;
  /** The page the schedule would open on now. */
  defaultPage: Readonly<Ref<number>>;
  /** YYYY-MM-DD */
  today: Readonly<Ref<string>>;
}

/**
 * Moves a schedule left open overnight on to the new day, unless another day
 * was picked. Whether one was is told when the page is selected: later the
 * default moves on by itself, as soon as the day's lessons are over, while
 * the schedule stays where it is.
 */
export function useDayTurnover(
  { selectedPage, defaultPage, today }: OpenSchedule,
  showDefaultPage: () => void,
): void {
  let isDefault = selectedPage.value === defaultPage.value;
  watch(selectedPage, (page) => {
    isDefault = page === defaultPage.value;
  });
  watch(today, () => {
    if (isDefault) showDefaultPage();
  });
}
