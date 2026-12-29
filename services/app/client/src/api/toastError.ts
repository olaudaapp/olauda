import { apiErrorMessage } from './errors';
import { useToast } from '@/common/composables/useToast';

/**
 * Says that something the user did has failed: with the server's own reason if
 * it is one they can act on, else with `fallback`, already translated.
 */
export function toastError(error: unknown, fallback: string): void {
  useToast().error(apiErrorMessage(error, fallback));
}
