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
      await useShareLink().shareLink(url);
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
      await useShareLink().shareLink(url);
      expect(writeText).toHaveBeenCalledExactlyOnceWith(url);
      expect(toast).toHaveBeenCalledWith('common.success.copy_link');
    },
  );

  it('reports a failed copy when the browser has no share sheet', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    writeText.mockRejectedValue(new Error('Denied'));
    await useShareLink().shareLink(url);
    expect(toast.error).toHaveBeenCalledWith('common.errors.copy_link');
  });
});
