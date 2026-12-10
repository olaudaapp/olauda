import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import type { Databases } from '@/modules/admin/types';
import { databasesQuery } from '@/modules/admin/utils/adminQueries';
import { useRouteQueryState } from './useRouteQueryState';

export type DatabaseName = keyof Databases;

export const DATABASE_NAMES: readonly DatabaseName[] = ['app', 'auth'];

export function isDatabaseName(value: string): value is DatabaseName {
  return DATABASE_NAMES.some((name) => name === value);
}

/** Both databases, polled while shown; the URL names the one on screen. */
export function useDatabases() {
  const { t } = useI18n();
  const { params, setParams } = useRouteQueryState<{
    database: DatabaseName;
  }>({
    defaults: { database: 'app' },
    rules: { database: DATABASE_NAMES },
  });

  const query = useQuery(databasesQuery());

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('admin.databases.errors.load')),
  );

  const database = computed(() => params.value.database);

  return {
    database,
    setDatabase: (next: DatabaseName) => setParams({ database: next }),
    stats: computed(() => query.data.value?.[database.value] ?? null),
    loading: computed(() => query.isPending.value),
    failed: computed(() => query.isError.value && !query.data.value),
    load: () => void query.refetch(),
  };
}
