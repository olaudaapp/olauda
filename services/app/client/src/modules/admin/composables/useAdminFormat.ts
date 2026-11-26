import { useI18n } from 'vue-i18n';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import { isValidTaskType } from '@/modules/tasks/utils/taskTypes';

export function useAdminFormat() {
  const i18n = useI18n();
  const t = (key: string, named?: Record<string, unknown>) =>
    i18n.t(key, named ?? {});
  const te = (key: string) => i18n.te(key);

  const getCategoryLabel = (category?: string | null) => {
    if (category === 'assignment') return t('tasks.categories.assignment');
    if (category === 'exam') return t('tasks.categories.exam');
    return category ?? '';
  };

  const getTypeLabel = (type?: string | null) => {
    if (isValidTaskType(type)) return t(`tasks.types.${type}`);
    return type ?? '';
  };

  const getSubjectName = (subject?: string, course?: string | null) =>
    subject ? formatSubjectDisplay(subject, course, t, te) : '';

  const fmtDate = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString(i18n.locale.value, {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      : '';

  const fmtDateTime = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleString(i18n.locale.value, {
          dateStyle: 'short',
          timeStyle: 'short',
        })
      : '';

  return {
    getCategoryLabel,
    getTypeLabel,
    getSubjectName,
    fmtDate,
    fmtDateTime,
  };
}
