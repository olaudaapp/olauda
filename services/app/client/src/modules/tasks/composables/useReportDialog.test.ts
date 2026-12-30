import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toastError } from '@/api/toastError';
import { useReportDialog, type Report } from './useReportDialog';

const toast = vi.hoisted(() => vi.fn());
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@/common/composables/useToast', () => ({ useToast: () => toast }));
vi.mock('@/common/utils/haptics', () => ({ haptic: vi.fn() }));
vi.mock('@/api/toastError', () => ({ toastError: vi.fn() }));

const send = vi.fn<(id: string, report: Report) => Promise<unknown>>();
const offline = new TypeError('Failed to fetch');

beforeEach(() => {
  vi.clearAllMocks();
  send.mockResolvedValue(undefined);
});

function fillIn(id: string) {
  const dialog = useReportDialog<string>({
    send,
    messages: { success: 'reported', error: 'not-reported' },
  });
  dialog.open(id);
  dialog.category.value = 'bullying';
  dialog.reason.value = 'About a classmate';
  return dialog;
}

describe('useReportDialog', () => {
  it('sends what was entered and closes', async () => {
    const dialog = fillIn('task');

    await dialog.submit();

    expect(send).toHaveBeenCalledExactlyOnceWith('task', {
      category: 'bullying',
      reason: 'About a classmate',
    });
    expect(dialog.isOpen.value).toBe(false);
    expect(toast).toHaveBeenCalledWith('reported');
  });

  it('keeps what was entered when sending fails, to try again', async () => {
    send.mockRejectedValueOnce(offline);
    const dialog = fillIn('task');

    await dialog.submit();

    expect(toastError).toHaveBeenCalledWith(offline, 'not-reported');
    expect(dialog.isOpen.value).toBe(true);
    expect(dialog.isSending.value).toBe(false);
    expect(dialog.reason.value).toBe('About a classmate');

    await dialog.submit();

    expect(send).toHaveBeenLastCalledWith('task', {
      category: 'bullying',
      reason: 'About a classmate',
    });
    expect(dialog.isOpen.value).toBe(false);
  });

  it('sends only once while it is on its way', async () => {
    const dialog = fillIn('task');

    await Promise.all([dialog.submit(), dialog.submit()]);

    expect(send).toHaveBeenCalledOnce();
  });

  it('starts out empty for something else, which stays open meanwhile', async () => {
    const dialog = fillIn('task');
    const sent = dialog.submit();
    dialog.cancel();
    dialog.open('another');

    expect(dialog.category.value).toBeNull();
    expect(dialog.reason.value).toBe('');

    await sent;

    expect(dialog.isOpen.value).toBe(true);
  });
});
