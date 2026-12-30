import { apiErrorMessage } from '@/api/errors';
import type {
  SortOrder,
  AdminUser,
  UserSort,
  UserStatusFilter,
} from '@/modules/admin/types';
import { adminKeys, fetchAdminUsers } from '@/modules/admin/utils/adminQueries';
import { useServerPagedList } from './useServerPagedList';

const USER_STATUS_FILTERS = [
  'all',
  'active',
  'banned',
  'superadmin',
] as const satisfies readonly UserStatusFilter[];

const USER_SORTS = [
  'createdAt',
  'lastActiveAt',
  'email',
] as const satisfies readonly UserSort[];

export function useAdminUsers() {
  return useServerPagedList<
    {
      search: string;
      status: UserStatusFilter;
      sort: UserSort;
      order: SortOrder;
    },
    AdminUser
  >({
    keyOf: adminKeys.userList,
    fetchBlock: fetchAdminUsers,
    listKey: adminKeys.userLists(),
    defaults: { search: '', status: 'all', sort: 'createdAt', order: 'desc' },
    rules: {
      status: USER_STATUS_FILTERS,
      sort: USER_SORTS,
    },
    ascendingSorts: ['email'],
    loadErrorMessage: (error) =>
      apiErrorMessage(error, 'Couldn’t load the users.'),
  });
}
