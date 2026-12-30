import { computed, ref, watch } from 'vue';
import { useEventListener } from '@vueuse/core';
import { registerPlugin } from '@capacitor/core';
import api, { API_BASE_URL, unwrap } from '@/api/client';
import { randomUrlSafe } from '@/api/pkce';
import { chosenLocale } from '@/i18n';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useSession } from '@/modules/auth/composables/useSession';
import { useGroups } from '@/modules/groups/composables/useGroups';

const widgets = registerPlugin<{
  /**
   * Whose widgets these are and the groups they may show. Returns whether any
   * are installed and the token they have. Without an account, everything
   * saved is deleted.
   */
  configure(options: {
    account: string;
    /** The group a widget shows until the user chooses one for it. */
    currentGroupId: string | null;
    groups: { id: string; name: string }[];
  }): Promise<{ installed: boolean; token: string | null }>;
  /** Lets the widgets fetch what they show, from then on without the app. */
  connect(options: {
    account: string;
    token: string;
    url: string;
    language: string;
  }): Promise<void>;
}>('Widgets');

/**
 * The widgets fetch their timelines from the API themselves, so they stay
 * current while the app is closed. They get a token of their own for it, which
 * opens nothing else; registering it on every visit keeps it from running out.
 */
export function useWidgets() {
  const user = useUserStore();
  const { isAuthReady, isApiUnreachable, isLoggedIn } = useSession();
  const { contextGroupId, userGroups } = useGroups();
  const groups = computed(() =>
    userGroups.value.filter(
      (group) => !group.banned && group.courseSetup !== 'pending',
    ),
  );
  const account = computed(() => {
    if (!isAuthReady.value || isApiUnreachable.value) return undefined;
    return isLoggedIn.value ? user.user?.id : '';
  });
  const currentGroupId = computed(
    () =>
      groups.value.find((group) => group.id === contextGroupId.value)?.id ??
      null,
  );
  const resume = ref(0);
  useEventListener(document, 'visibilitychange', () => {
    if (!document.hidden) resume.value++;
  });
  // One for all runs, so overlapping ones can't replace each other's.
  const newToken = randomUrlSafe();

  watch(
    [account, groups, currentGroupId, chosenLocale, resume],
    async ([owner, shown, current, language], _, onCleanup) => {
      if (owner === undefined) return;
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      try {
        const { installed, token: saved } = await widgets.configure({
          account: owner,
          currentGroupId: owner ? current : null,
          groups: owner ? shown.map(({ id, name }) => ({ id, name })) : [],
        });
        if (cancelled || !owner || !installed) return;
        const token = saved ?? newToken;
        await unwrap(api.PUT('/user/widgets', { body: { token } }));
        if (cancelled) return;
        await widgets.connect({
          account: owner,
          token,
          url: `${API_BASE_URL}/widgets`,
          language,
        });
      } catch {
        // Tried again on the next visit; until then they show what they have.
      }
    },
    { immediate: true },
  );
}
