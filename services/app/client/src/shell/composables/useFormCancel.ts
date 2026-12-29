import { toValue, type MaybeRefOrGetter } from 'vue';
import { useConfirmDiscard } from './useConfirmDiscard';

/** Cancels a form, but asks first while that would lose something. */
export function useFormCancel(
  hasUnsavedInput: MaybeRefOrGetter<boolean>,
  cancel: () => void,
) {
  const confirmDiscard = useConfirmDiscard();
  // A second try while the question is up must not ask again.
  let isAsking = false;

  return async function requestCancel() {
    if (isAsking) return;
    if (toValue(hasUnsavedInput)) {
      isAsking = true;
      const isDiscarded = await confirmDiscard();
      isAsking = false;
      if (!isDiscarded) return;
    }
    cancel();
  };
}
