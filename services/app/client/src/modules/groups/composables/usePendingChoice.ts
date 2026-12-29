import { shallowRef, watch, type Ref } from 'vue';

/**
 * A saved setting as its control shows it: a new choice shows at once, and
 * goes back to what is saved if `save` answers that it was not.
 */
export function usePendingChoice<T>(
  saved: Readonly<Ref<T>>,
  save: (choice: T) => Promise<boolean>,
) {
  const shown = shallowRef(saved.value) as Ref<T>;

  function showSaved() {
    shown.value = saved.value;
  }
  watch(saved, showSaved);

  async function choose(choice: T) {
    shown.value = choice;
    if (!(await save(choice))) showSaved();
  }

  return { shown, choose };
}
