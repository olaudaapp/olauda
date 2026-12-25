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
}

const FORM_FIELD_KEY: InjectionKey<() => FormField> = Symbol('form-field');

/** Tells the control inside a form group whether the group shows an error. */
export function provideFormField(field: () => FormField): void {
  provide(FORM_FIELD_KEY, field);
}

/**
 * `aria-invalid` for a control, set while its form group shows an error. A
 * group may hold further controls, so only the one with the group's id counts;
 * one without an id is the group's only control.
 */
export function useFieldInvalid(
  id: () => string | undefined = () => undefined,
): ComputedRef<true | undefined> {
  const field = inject(FORM_FIELD_KEY, undefined);
  return computed(() => {
    const group = field?.();
    if (!group?.hasError) return undefined;
    const controlId = id();
    return !controlId || controlId === group.id ? true : undefined;
  });
}
