import { apiErrorMessage } from '@/api/errors';
import type {
  GroupSort,
  GroupStatusFilter,
  GroupTypeFilter,
  SortOrder,
  AdminGroup,
} from '@/modules/admin/types';
import {
  adminKeys,
  fetchAdminGroups,
} from '@/modules/admin/utils/adminQueries';
import { useServerPagedList } from './useServerPagedList';

const GROUP_TYPE_FILTERS = [
  'all',
  'regular',
  'abitur',
] as const satisfies readonly GroupTypeFilter[];

const GROUP_STATUS_FILTERS = [
  'all',
  'active',
  'banned',
] as const satisfies readonly GroupStatusFilter[];

const GROUP_SORTS = [
  'createdAt',
  'name',
  'memberCount',
  'itemCount',
] as const satisfies readonly GroupSort[];

export function useAdminGroups() {
  return useServerPagedList<
    {
      search: string;
      type: GroupTypeFilter;
      status: GroupStatusFilter;
      sort: GroupSort;
      order: SortOrder;
    },
    AdminGroup
  >({
    keyOf: adminKeys.groupList,
    fetchBlock: fetchAdminGroups,
    listKey: adminKeys.groupLists(),
    defaults: {
      search: '',
      type: 'all',
      status: 'all',
      sort: 'createdAt',
      order: 'desc',
    },
    rules: {
      type: GROUP_TYPE_FILTERS,
      status: GROUP_STATUS_FILTERS,
      sort: GROUP_SORTS,
    },
    ascendingSorts: ['name'],
    loadErrorMessage: (error) =>
      apiErrorMessage(error, 'Couldn’t load the groups.'),
  });
}
