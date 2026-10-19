import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { AdminBan } from '@/modules/admin/types';
import { adminKeys, bansQuery } from '@/modules/admin/utils/adminQueries';

/** The i18n section of each kind of ban, which holds its texts. */
const SECTION = { user: 'users', group: 'groups' } as const;

/** What a lifted ban changes besides the ban list, as the ban buttons of the
 * account and group pages invalidate it. */
const AFFECTED: Record<AdminBan['kind'], (readonly unknown[])[]> = {
  user: [adminKeys.users(), adminKeys.stats()],
  group: [adminKeys.groups()],
};

function liftRequest(ban: AdminBan) {
  const params = { params: { path: { id: ban.id } } };
  return unwrap(
    ban.kind === 'user'
      ? api.DELETE('/admin/users/{id}/ban', params)
      : api.DELETE('/admin/groups/{id}/ban', params),
  );
}

/** Every banned account and group, with the bans lifted from here. */
export function useAdminBans() {
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const { t } = useI18n();

  const query = useInfiniteQuery(bansQuery());

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('admin.bans.errors.load')),
  );

  const bans = computed(
    () => query.data.value?.pages.flatMap(({ items }) => items) ?? [],
  );
  // The latest page knows best how many there are by now.
  const total = computed(() => query.data.value?.pages.at(-1)?.total ?? 0);

  async function loadMore() {
    const result = await query.fetchNextPage();
    if (result.isFetchNextPageError) {
      toast.error(apiErrorMessage(result.error, t('admin.bans.errors.load')));
    }
  }

  const lifting = useMutation({
    mutationFn: liftRequest,
    onSuccess: (_, ban) =>
      Promise.all(
        [adminKeys.bans(), ...AFFECTED[ban.kind]].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
    onError: (error, ban) =>
      toast.error(
        apiErrorMessage(error, t(`admin.${SECTION[ban.kind]}.errors.unban`)),
      ),
  });

  async function liftBan(ban: AdminBan) {
    const section = SECTION[ban.kind];
    const confirmed = await confirmModal.ask({
      title: t(`admin.${section}.unban_modal.title`),
      content: t(`admin.${section}.unban_modal.content`, {
        email: ban.email,
        name: ban.name,
      }),
      submitText: t('admin.bans.lift'),
    });
    if (confirmed) lifting.mutate(ban);
  }

  return {
    bans,
    total,
    loading: query.isPending,
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    loadMore,
    liftingId: computed(() =>
      lifting.isPending.value ? lifting.variables.value?.id : undefined,
    ),
    liftBan,
  };
}
