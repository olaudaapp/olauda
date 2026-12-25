import { prefersReducedMotion } from '@/common/utils/motion';

const CONTROLS = ['input', 'textarea', 'button', 'select']
  .map((tag) => `${tag}:not(:disabled)`)
  .join(', ');

/**
 * Takes the user to the first field of `form` that shows an error, so they
 * neither search a long form for it nor, without seeing the form, have to
 * guess which field it is about.
 */
export function focusFirstInvalidField(form: HTMLElement): void {
  const control = form
    .querySelector('[data-invalid]')
    ?.querySelector<HTMLElement>(CONTROLS);
  if (!control) return;

  // Focusing alone may leave the field under the dialog's sticky title.
  control.focus({ preventScroll: true });
  control.scrollIntoView({
    block: 'center',
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
}
