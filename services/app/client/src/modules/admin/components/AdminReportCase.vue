<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatSubjectDisplay } from '@/modules/courses/utils/subjectLabels';
import TaskPreview from '@/modules/tasks/components/TaskPreview.vue';
import { contentRoute } from '@/modules/shares/utils/routes';
import { formatDate, plural } from '@/modules/admin/utils/format';
import {
  REPORT_TYPE_LABELS,
  type ReportCase,
} from '@/modules/admin/utils/reportCases';
import AdminLink from './AdminLink.vue';
import AdminMark from './AdminMark.vue';
import AdminReportFile from './AdminReportFile.vue';
import AdminReportReason from './AdminReportReason.vue';

const props = defineProps<{ reportCase: ReportCase }>();

const emit = defineEmits<{
  dismiss: [];
  deleteContent: [];
  banAuthor: [];
}>();

const i18n = useI18n();
const { t } = i18n;

const content = computed(() => props.reportCase.content);
const isOpen = computed(() => content.value.status === 'open');

/** Kept only until the report is decided. */
const reportedFile = computed(() =>
  content.value.reportType === 'media'
    ? content.value.itemAttachments[0]
    : undefined,
);

const typeLabel = computed(() => REPORT_TYPE_LABELS[content.value.reportType]);

/** What it is, and what of it a title leaves open. */
const kind = computed(() => {
  const { reportType, itemCategory, itemType, itemSubject, itemCourse } =
    content.value;
  const { itemDueDate } = content.value;
  const parts = [
    reportType === 'task' && itemCategory
      ? t(`tasks.categories.${itemCategory}`)
      : typeLabel.value,
    ...(itemType ? [t(`tasks.types.${itemType}`)] : []),
    ...(itemSubject
      ? [
          formatSubjectDisplay(itemSubject, itemCourse, t, (key) =>
            i18n.te(key),
          ),
        ]
      : []),
    ...(itemDueDate ? [formatDate(itemDueDate)] : []),
  ];
  return parts.join(', ');
});

/** The task or note in its group; a file has no page of its own. */
const contentLink = computed(() => {
  const { contentDeleted, reportType, itemTenantId, itemId, groupName } =
    content.value;
  if (contentDeleted || !itemTenantId || !groupName) return null;
  return reportType === 'media'
    ? null
    : contentRoute(itemTenantId, { kind: reportType, id: itemId });
});

const decision = computed(() => {
  const { status, decidedAt, decidedByEmail } = content.value;
  if (status === 'open' || !decidedAt) return null;
  const verb = status === 'upheld' ? 'Upheld' : 'Dismissed';
  const by = decidedByEmail ? ` by ${decidedByEmail}` : '';
  return `${verb}${by} on ${formatDate(decidedAt)}`;
});

// A dismissed report is settled: its content stays. An upheld one can still be
// followed by a ban.
const canDelete = computed(
  () =>
    isOpen.value ||
    (content.value.status === 'upheld' && !content.value.contentDeleted),
);
const canBan = computed(
  () =>
    content.value.status !== 'dismissed' &&
    content.value.authorStanding === 'member',
);
</script>

<!-- What was reported on one side, why and what to do about it on the other. -->
<template>
  <article
    class="grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
  >
    <div class="flex min-w-0 flex-col gap-3">
      <AdminReportFile v-if="reportedFile" :file="reportedFile" />
      <TaskPreview
        :title="content.itemTitle || 'Without a name'"
        :description="content.itemDescription"
        :note="content.itemEditorNote"
        :attachments="reportedFile ? [] : content.itemAttachments"
      >
        <template #meta>
          <span class="flex flex-wrap gap-x-4 type-secondary">
            <span>{{ kind }}</span>
            <RouterLink
              v-if="contentLink"
              :to="contentLink"
              class="relative touch-target underline underline-offset-2 hover-brighten"
              >Open in Group</RouterLink
            >
            <span
              v-if="content.contentDeleted"
              class="font-semibold text-danger"
              >Deleted meanwhile</span
            >
          </span>
        </template>
      </TaskPreview>
    </div>

    <div class="flex min-w-0 flex-col gap-4">
      <ul class="flex flex-col gap-3">
        <li v-for="report in reportCase.reports" :key="report.id">
          <AdminReportReason :report="report" />
        </li>
      </ul>

      <dl
        class="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2.5 text-sm wrap-anywhere md:gap-y-1"
      >
        <template v-if="content.creatorEmail">
          <dt class="text-on-ghost-muted">Author</dt>
          <dd>
            <AdminLink
              v-if="content.authorId"
              :to="{ name: 'admin-user', params: { userId: content.authorId } }"
              >{{ content.creatorEmail }}</AdminLink
            >
            <template v-else>{{ content.creatorEmail }}</template>
            <AdminMark v-if="content.authorStanding === 'banned'" danger
              >Banned</AdminMark
            >
            <AdminMark v-else-if="content.authorStanding === 'superadmin'"
              >Superadmin</AdminMark
            >
            <span v-if="content.authorUpheldCount" class="block text-danger"
              >{{ plural(content.authorUpheldCount, 'other upheld report') }} in
              90 days</span
            >
          </dd>
        </template>
        <template v-if="content.groupName && content.itemTenantId">
          <dt class="text-on-ghost-muted">Group</dt>
          <dd>
            <AdminLink
              :to="{
                name: 'admin-group',
                params: { adminGroupId: content.itemTenantId },
              }"
              >{{ content.groupName }}</AdminLink
            >
          </dd>
        </template>
      </dl>

      <p v-if="decision" class="type-secondary">{{ decision }}</p>

      <!-- As wide as the phone, so each is easy to hit with a thumb. -->
      <div
        v-if="isOpen || canDelete || canBan"
        class="flex flex-wrap gap-2 max-md:*:flex-auto max-md:*:px-2!"
      >
        <BaseButton v-if="isOpen" surface @click="emit('dismiss')">
          Dismiss
        </BaseButton>
        <BaseButton v-if="canDelete" surface @click="emit('deleteContent')">
          {{ content.contentDeleted ? 'Uphold' : `Delete ${typeLabel}` }}
        </BaseButton>
        <BaseButton v-if="canBan" surface @click="emit('banAuthor')">
          Ban Author
        </BaseButton>
      </div>
    </div>
  </article>
</template>
