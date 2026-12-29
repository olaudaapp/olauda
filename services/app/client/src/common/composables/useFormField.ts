import {
  computed,
  inject,
  provide,
  type ComputedRef,
  type InjectionKey,
} from 'vue';

interface FormField {
  id: string;
  hasError: boolean;
  /** The ids of the texts that explain the control: its hint, its error. */
  describedBy?: string;
}

const FORM_FIELD_KEY: InjectionKey<() => FormField> = Symbol('form-field');

/** Tells the control inside a form group what the group shows around it. */
export function provideFormField(field: () => FormField): void {
  provide(FORM_FIELD_KEY, field);
}

/**
 * The form group around a control, if the group is about this one. A group may
 * hold further controls, so only the one with the group's id counts; one
 * without an id is the group's only control.
 */
function useOwnField(id: () => string | undefined) {
  const field = inject(FORM_FIELD_KEY, undefined);
  return computed(() => {
    const group = field?.();
    const controlId = id();
    return group && (!controlId || controlId === group.id) ? group : undefined;
  });
}

/** `aria-invalid` for a control, set while its form group shows an error. */
export function useFieldInvalid(
  id: () => string | undefined = () => undefined,
): ComputedRef<true | undefined> {
  const field = useOwnField(id);
  return computed(() => field.value?.hasError || undefined);
}

/** `aria-describedby` for a control: the hint and the error of its form group. */
export function useFieldDescription(
  id: () => string | undefined = () => undefined,
): ComputedRef<string | undefined> {
  const field = useOwnField(id);
  return computed(() => field.value?.describedBy);
}
