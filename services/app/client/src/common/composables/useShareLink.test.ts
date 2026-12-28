import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAbsoluteUrl } from './useAbsoluteUrl';
import { useShareLink } from './useShareLink';

const platform = vi.hoisted(() => ({ isNativeApp: false }));
const nativeShare = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));

vi.mock('@/api/platform', () => platform);
vi.mock('@capacitor/share', () => ({ Share: { share: nativeShare } }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('./useToast', () => ({ useToast: () => toast }));
vi.mock('vue-router', () => ({
  useRouter: () => ({ resolve: (href: string) => ({ href }) }),
}));

const webShare = vi.fn();
const writeText = vi.fn();
const url = 'https://app.example/group/1/tasks/2';

beforeEach(() => {
  platform.isNativeApp = false;
  vi.stubGlobal('navigator', { share: webShare, clipboard: { writeText } });
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('sharing app links', () => {
  it.each(['capacitor://localhost', 'https://localhost'])(
    'shares the public URL through Capacitor from %s',
    async (origin) => {
      platform.isNativeApp = true;
      vi.stubEnv('VITE_APP_URL', 'https://app.example');
      vi.stubGlobal('window', { location: { origin } });
      const { absoluteUrl } = useAbsoluteUrl();
      const { shareLink } = useShareLink();
      await shareLink(absoluteUrl('/group/1/tasks/2'));
      expect(nativeShare).toHaveBeenCalledExactlyOnceWith({ url });
      expect(webShare).not.toHaveBeenCalled();
      expect(writeText).not.toHaveBeenCalled();
    },
  );

  it('keeps the web origin and opens the browser sheet', async () => {
    vi.stubGlobal('window', {
      location: { origin: 'https://preview.example' },
    });
    vi.stubEnv('VITE_APP_URL', 'https://app.example');
    const { absoluteUrl } = useAbsoluteUrl();
    await useShareLink().shareLink(absoluteUrl('/invite/abc'));
    expect(webShare).toHaveBeenCalledExactlyOnceWith({
      url: 'https://preview.example/invite/abc',
    });
    expect(nativeShare).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    'does not copy after cancellation (native %s)',
    async (native) => {
      platform.isNativeApp = native;
      nativeShare.mockRejectedValue(new Error('Share canceled'));
      webShare.mockRejectedValue(new DOMException('Canceled', 'AbortError'));
      expect(await useShareLink().shareLink(url)).toBe(false);
      expect(writeText).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    },
  );

  it.each([true, false])(
    'copies the link on failure (native %s)',
    async (native) => {
      platform.isNativeApp = native;
      nativeShare.mockRejectedValue(new Error('Unavailable'));
      webShare.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
      expect(await useShareLink().shareLink(url)).toBe(true);
      expect(writeText).toHaveBeenCalledExactlyOnceWith(url);
      expect(toast).toHaveBeenCalledWith('common.success.copy_link');
    },
  );

  it('reports a failed copy when the browser has no share sheet', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    writeText.mockRejectedValue(new Error('Denied'));
    expect(await useShareLink().shareLink(url)).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('common.errors.copy_link');
  });

  it('sends a message and its link in one piece', async () => {
    const options = { text: 'Let me in:', copied: 'Send it on.' };
    const message = `Let me in:\n${url}`;
    expect(await useShareLink().shareLink(url, options)).toBe(true);
    expect(webShare).toHaveBeenCalledExactlyOnceWith({ text: message });

    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await useShareLink().shareLink(url, options);
    expect(writeText).toHaveBeenCalledExactlyOnceWith(message);
    expect(toast).toHaveBeenCalledExactlyOnceWith('Send it on.');
  });
});
